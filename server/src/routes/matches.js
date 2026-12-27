import express from 'express';
import { computeScoreboard } from '../domain/scoreboard.js';
import { requireAdmin, requireAuth, verifyToken } from '../middleware/auth.js';
import { formatBallRow } from '../sim/runner.js';

function getOptionalUserId(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const payload = verifyToken(header.slice(7).trim());
    return payload?.sub ? `user:${payload.sub}` : null;
  } catch {
    return null;
  }
}

export function createMatchesRouter({ db, runners = new Map(), hub = null }) {
  const router = express.Router();

  // In-memory live poll state keyed by `${matchId}:${cycle}` -> Map<voterKey, optionId>
  const pollVotes = new Map();

  function getPollPayload(matchId, cycle, teams, voterKey = null) {
    const pollKey = `${matchId}:${cycle}`;
    const votesMap = pollVotes.get(pollKey) || new Map();
    const counts = { team0: 0, team1: 0 };
    for (const choice of votesMap.values()) {
      if (choice === 'team0') counts.team0 += 1;
      else if (choice === 'team1') counts.team1 += 1;
    }
    const totalVotes = counts.team0 + counts.team1;
    const pct0 = totalVotes > 0 ? Math.round((counts.team0 / totalVotes) * 100) : 50;
    const pct1 = totalVotes > 0 ? 100 - pct0 : 50;

    return {
      matchId,
      cycle,
      question: `Who wins Cycle #${cycle}?`,
      totalVotes,
      userVote: voterKey ? votesMap.get(voterKey) || null : null,
      options: [
        { id: 'team0', label: teams[0], votes: counts.team0, pct: pct0 },
        { id: 'team1', label: teams[1], votes: counts.team1, pct: pct1 },
      ],
    };
  }

  router.get('/', async (_req, res) => {
    try {
      const matchRes = await db.query(
        'SELECT id, teams, status, cycle, created_at FROM matches ORDER BY id ASC'
      );

      const matches = await Promise.all(
        matchRes.rows.map(async (m) => {
          const ballsRes = await db.query(
            `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
             FROM balls
             WHERE match_id = $1 AND cycle = $2
             ORDER BY seq ASC`,
            [m.id, m.cycle]
          );
          const balls = ballsRes.rows.map(formatBallRow);
          const teams = Array.isArray(m.teams) ? m.teams : ['India', 'Australia'];
          const scoreboard = computeScoreboard(balls, teams, Number(m.cycle));
          return {
            id: m.id,
            teams,
            status: m.status,
            cycle: Number(m.cycle),
            scoreboard,
          };
        })
      );

      return res.json({ matches });
    } catch (err) {
      console.error('GET /api/matches error:', err);
      return res.status(500).json({ error: 'Failed to load matches' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const matchRes = await db.query(
        'SELECT id, teams, status, cycle FROM matches WHERE id = $1',
        [id]
      );
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const m = matchRes.rows[0];
      const teams = Array.isArray(m.teams) ? m.teams : ['India', 'Australia'];
      const ballsRes = await db.query(
        `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
         FROM balls
         WHERE match_id = $1 AND cycle = $2
         ORDER BY seq ASC`,
        [id, m.cycle]
      );
      const balls = ballsRes.rows.map(formatBallRow);
      const scoreboard = computeScoreboard(balls, teams, Number(m.cycle));

      return res.json({
        id: m.id,
        teams,
        status: m.status,
        cycle: Number(m.cycle),
        openOver: scoreboard.openOver,
        scoreboard,
      });
    } catch (err) {
      console.error('GET /api/matches/:id error:', err);
      return res.status(500).json({ error: 'Failed to load match' });
    }
  });

  router.get('/:id/balls', async (req, res) => {
    try {
      const { id } = req.params;
      const sinceRaw = req.query.since ?? '0';
      const since = Number(sinceRaw);
      if (!Number.isInteger(since) || since < 0) {
        return res.status(400).json({ error: 'since must be a non-negative integer' });
      }

      const matchRes = await db.query('SELECT id FROM matches WHERE id = $1', [id]);
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const ballsRes = await db.query(
        `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
         FROM balls
         WHERE match_id = $1 AND seq > $2
         ORDER BY seq ASC`,
        [id, since]
      );

      return res.json({
        matchId: id,
        since,
        balls: ballsRes.rows.map(formatBallRow),
      });
    } catch (err) {
      console.error('GET /api/matches/:id/balls error:', err);
      return res.status(500).json({ error: 'Failed to load balls' });
    }
  });

  router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const runner = runners.get(id);
      if (!runner) {
        return res.status(404).json({ error: 'Simulator not found for match' });
      }

      const countRaw = req.body?.count ?? 1;
      const count = Number(countRaw);
      if (!Number.isInteger(count) || count < 1 || count > 250) {
        return res.status(400).json({ error: 'count must be an integer between 1 and 250' });
      }

      const balls = await runner.simulate(count);
      return res.json({
        matchId: id,
        simulated: balls.length,
        lastSeq: balls[balls.length - 1]?.seq ?? 0,
        balls,
      });
    } catch (err) {
      console.error('POST /api/matches/:id/simulate error:', err);
      return res.status(500).json({ error: 'Simulation failed' });
    }
  });

  router.get('/:id/stats', async (req, res) => {
    try {
      const { id } = req.params;
      const runner = runners.get(id);
      const status = runner ? runner.getStatus() : { running: false, intervalMs: 2500 };
      const viewerCount = hub ? hub.getViewerCount(id) : 0;
      return res.json({
        matchId: id,
        viewerCount,
        running: status.running,
        intervalMs: status.intervalMs,
      });
    } catch (err) {
      console.error('GET /api/matches/:id/stats error:', err);
      return res.status(500).json({ error: 'Failed to fetch match stats' });
    }
  });

  router.post('/:id/controls', requireAuth, requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const runner = runners.get(id);
      if (!runner) {
        return res.status(404).json({ error: 'Simulator not found for match' });
      }

      const { action, intervalMs } = req.body || {};
      if (intervalMs !== undefined) {
        const parsed = Number(intervalMs);
        if (!Number.isFinite(parsed) || parsed < 300 || parsed > 15_000) {
          return res.status(400).json({ error: 'intervalMs must be between 300 and 15000' });
        }
        runner.setIntervalMs(parsed);
      }

      if (action === 'pause') {
        runner.stop();
      } else if (action === 'resume') {
        runner.start();
      } else if (action !== undefined) {
        return res.status(400).json({ error: 'action must be "pause" or "resume"' });
      }

      const status = runner.getStatus();
      if (hub) {
        hub.broadcast(id, {
          type: 'sim_status',
          matchId: id,
          running: status.running,
          intervalMs: status.intervalMs,
        });
      }

      return res.json({ matchId: id, ...status });
    } catch (err) {
      console.error('POST /api/matches/:id/controls error:', err);
      return res.status(500).json({ error: 'Failed to update simulator controls' });
    }
  });

  router.get('/:id/poll', async (req, res) => {
    try {
      const { id } = req.params;
      const matchRes = await db.query('SELECT teams, cycle FROM matches WHERE id = $1', [id]);
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const m = matchRes.rows[0];
      const teams = Array.isArray(m.teams) ? m.teams : ['India', 'Australia'];
      const voterKey =
        getOptionalUserId(req) ||
        (typeof req.query.voterId === 'string' && req.query.voterId.trim()
          ? `guest:${req.query.voterId.trim().slice(0, 64)}`
          : null);

      return res.json(getPollPayload(id, Number(m.cycle), teams, voterKey));
    } catch (err) {
      console.error('GET /api/matches/:id/poll error:', err);
      return res.status(500).json({ error: 'Failed to load poll' });
    }
  });

  router.post('/:id/poll/vote', async (req, res) => {
    try {
      const { id } = req.params;
      const optionId = req.body?.optionId;
      if (optionId !== 'team0' && optionId !== 'team1') {
        return res.status(400).json({ error: 'optionId must be "team0" or "team1"' });
      }

      const matchRes = await db.query('SELECT teams, cycle FROM matches WHERE id = $1', [id]);
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const m = matchRes.rows[0];
      const cycle = Number(m.cycle);
      const teams = Array.isArray(m.teams) ? m.teams : ['India', 'Australia'];

      const guestId =
        typeof req.body?.voterId === 'string' && req.body.voterId.trim()
          ? `guest:${req.body.voterId.trim().slice(0, 64)}`
          : `ip:${req.ip || 'anon'}`;
      const voterKey = getOptionalUserId(req) || guestId;

      const pollKey = `${id}:${cycle}`;
      let votesMap = pollVotes.get(pollKey);
      if (!votesMap) {
        votesMap = new Map();
        pollVotes.set(pollKey, votesMap);
      }
      votesMap.set(voterKey, optionId);

      const payload = getPollPayload(id, cycle, teams, voterKey);
      if (hub) {
        // Broadcast aggregate poll counts (without per-user userVote)
        hub.broadcast(id, {
          type: 'poll',
          matchId: payload.matchId,
          cycle: payload.cycle,
          question: payload.question,
          totalVotes: payload.totalVotes,
          options: payload.options,
        });
      }

      return res.status(200).json(payload);
    } catch (err) {
      console.error('POST /api/matches/:id/poll/vote error:', err);
      return res.status(500).json({ error: 'Failed to record vote' });
    }
  });

  return router;
}

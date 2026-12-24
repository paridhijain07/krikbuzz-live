import express from 'express';
import { computeScoreboard } from '../domain/scoreboard.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { formatBallRow } from '../sim/runner.js';

export function createMatchesRouter({ db, runners = new Map() }) {
  const router = express.Router();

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

  return router;
}

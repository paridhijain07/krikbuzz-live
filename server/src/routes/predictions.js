import express from 'express';
import { computeScoreboard } from '../domain/scoreboard.js';
import {
  PREDICTION_BUCKETS,
  getBucket,
  isValidBucket,
  scorePrediction,
} from '../domain/scoring.js';
import { requireAuth } from '../middleware/auth.js';
import { formatBallRow } from '../sim/runner.js';

export async function getLeaderboard(db, matchId) {
  const res = await db.query(
    `SELECT u.id AS user_id,
            u.name,
            COALESCE(SUM(COALESCE(p.points, 0)), 0)::int AS points,
            COUNT(p.id)::int AS predictions_count,
            COUNT(p.id) FILTER (WHERE p.points IS NOT NULL)::int AS scored_count,
            COUNT(p.id) FILTER (WHERE p.points > 0)::int AS hit_count,
            COUNT(p.id) FILTER (WHERE p.points = 10)::int AS exact_hits
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1
     GROUP BY u.id, u.name
     ORDER BY points DESC, exact_hits DESC, u.id ASC
     LIMIT 50`,
    [matchId]
  );

  // Compute current active scoring streak (consecutive recent scored overs with points > 0)
  const userIds = res.rows.map((r) => Number(r.user_id));
  const streakMap = new Map();
  if (userIds.length > 0) {
    const recentRes = await db.query(
      `SELECT user_id, points
       FROM predictions
       WHERE match_id = $1 AND user_id = ANY($2::int[]) AND points IS NOT NULL
       ORDER BY user_id ASC, cycle DESC, innings DESC, over DESC`,
      [matchId, userIds]
    );
    const doneUsers = new Set();
    for (const row of recentRes.rows) {
      const uid = Number(row.user_id);
      if (doneUsers.has(uid)) continue;
      if (Number(row.points) > 0) {
        streakMap.set(uid, (streakMap.get(uid) || 0) + 1);
      } else {
        doneUsers.add(uid);
      }
    }
  }

  return res.rows.map((r, idx) => {
    const uid = Number(r.user_id);
    const scoredCount = Number(r.scored_count || 0);
    const hitCount = Number(r.hit_count || 0);
    return {
      rank: idx + 1,
      userId: uid,
      name: r.name,
      points: Number(r.points),
      predictionsCount: Number(r.predictions_count),
      exactHits: Number(r.exact_hits),
      streak: streakMap.get(uid) || 0,
      accuracy: scoredCount > 0 ? Math.round((hitCount / scoredCount) * 100) : 0,
    };
  });
}

export async function scoreOverPredictions(db, { matchId, cycle, innings, over, runs }) {
  const pts05 = scorePrediction('0-5', runs);
  const pts610 = scorePrediction('6-10', runs);
  const pts11 = scorePrediction('11+', runs);

  // Single idempotent SQL update: sets exact score, so running twice never double-counts
  const updateRes = await db.query(
    `UPDATE predictions
     SET points = CASE bucket
       WHEN '0-5' THEN $5::int
       WHEN '6-10' THEN $6::int
       WHEN '11+' THEN $7::int
       ELSE 0
     END
     WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over = $4`,
    [matchId, cycle, innings, over, pts05, pts610, pts11]
  );

  return {
    updatedCount: updateRes.rowCount,
    actualRuns: runs,
    actualBucket: getBucket(runs),
  };
}

async function getCurrentOpenWindow(client, matchId) {
  const matchRes = await client.query(
    'SELECT id, teams, cycle FROM matches WHERE id = $1',
    [matchId]
  );
  if (matchRes.rowCount === 0) return null;

  const match = matchRes.rows[0];
  const cycle = Number(match.cycle);
  const teams = Array.isArray(match.teams) ? match.teams : ['India', 'Australia'];

  const ballsRes = await client.query(
    `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
     FROM balls
     WHERE match_id = $1 AND cycle = $2
     ORDER BY seq ASC`,
    [matchId, cycle]
  );
  const balls = ballsRes.rows.map(formatBallRow);
  const sb = computeScoreboard(balls, teams, cycle);

  // Also check if openOver has already been locked in overs table
  let openOver = sb.openOver;
  if (openOver !== null) {
    const lockRes = await client.query(
      `SELECT locked_at FROM overs
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over = $4`,
      [matchId, cycle, sb.innings, openOver]
    );
    if (lockRes.rowCount > 0 && lockRes.rows[0].locked_at !== null) {
      openOver = openOver < 20 ? openOver + 1 : null;
    }
  }

  return {
    matchId,
    cycle,
    innings: sb.innings,
    openOver,
    completed: sb.completed,
  };
}

export function createPredictionsRouter({ db }) {
  const router = express.Router({ mergeParams: true });

  router.get('/:id/predictions/open', async (req, res) => {
    try {
      const window = await getCurrentOpenWindow(db, req.params.id);
      if (!window) {
        return res.status(404).json({ error: 'Match not found' });
      }
      return res.json({ ...window, buckets: PREDICTION_BUCKETS });
    } catch (err) {
      console.error('GET open prediction over error:', err);
      return res.status(500).json({ error: 'Failed to get open over' });
    }
  });

  router.get('/:id/predictions', requireAuth, async (req, res) => {
    try {
      const window = await getCurrentOpenWindow(db, req.params.id);
      if (!window) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const predsRes = await db.query(
        `SELECT id, user_id, match_id, cycle, innings, over, bucket, points, created_at
         FROM predictions
         WHERE user_id = $1 AND match_id = $2 AND cycle = $3
         ORDER BY innings DESC, over DESC`,
        [req.user.id, req.params.id, window.cycle]
      );
      return res.json({
        ...window,
        buckets: PREDICTION_BUCKETS,
        predictions: predsRes.rows.map((p) => ({
          id: p.id,
          userId: p.user_id,
          matchId: p.match_id,
          cycle: Number(p.cycle),
          innings: Number(p.innings),
          over: Number(p.over),
          bucket: p.bucket,
          points: p.points === null ? null : Number(p.points),
          createdAt: p.created_at,
        })),
      });
    } catch (err) {
      console.error('GET predictions error:', err);
      return res.status(500).json({ error: 'Failed to load predictions' });
    }
  });

  router.post('/:id/predictions', requireAuth, async (req, res) => {
    const matchId = req.params.id;
    const { bucket } = req.body || {};
    const overRaw = req.body?.over;

    if (!isValidBucket(bucket)) {
      return res.status(400).json({
        error: `Invalid bucket. Must be one of: ${PREDICTION_BUCKETS.join(', ')}`,
      });
    }

    const over = overRaw !== undefined ? Number(overRaw) : null;
    if (over !== null && (!Number.isInteger(over) || over < 1 || over > 20)) {
      return res.status(400).json({ error: 'over must be an integer between 1 and 20' });
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const window = await getCurrentOpenWindow(client, matchId);
      if (!window) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Match not found' });
      }

      const targetOver = over ?? window.openOver;
      const targetInnings =
        req.body?.innings !== undefined ? Number(req.body.innings) : window.innings;
      const targetCycle =
        req.body?.cycle !== undefined ? Number(req.body.cycle) : window.cycle;

      if (targetOver === null || window.completed) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'No over is currently open for predictions' });
      }

      // Ensure the over row exists so FOR SHARE acquires a real row lock
      await client.query(
        `INSERT INTO overs (match_id, cycle, innings, over, locked_at)
         VALUES ($1, $2, $3, $4, NULL)
         ON CONFLICT (match_id, cycle, innings, over) DO NOTHING`,
        [matchId, targetCycle, targetInnings, targetOver]
      );

      // Lock the over row in shared mode to prevent race with runner locking it
      const overRes = await client.query(
        `SELECT locked_at FROM overs
         WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over = $4
         FOR SHARE`,
        [matchId, targetCycle, targetInnings, targetOver]
      );

      if (overRes.rows[0]?.locked_at !== null) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'This over is already locked' });
      }

      // Only the next over that has not started is open
      if (
        targetCycle !== window.cycle ||
        targetInnings !== window.innings ||
        targetOver !== window.openOver
      ) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: `Only over ${window.openOver} of innings ${window.innings} is open for predictions`,
          openOver: window.openOver,
        });
      }

      const insertRes = await client.query(
        `INSERT INTO predictions (user_id, match_id, cycle, innings, over, bucket)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, match_id, cycle, innings, over, bucket, points, created_at`,
        [req.user.id, matchId, targetCycle, targetInnings, targetOver, bucket]
      );

      await client.query('COMMIT');
      const p = insertRes.rows[0];
      return res.status(201).json({
        prediction: {
          id: p.id,
          userId: p.user_id,
          matchId: p.match_id,
          cycle: Number(p.cycle),
          innings: Number(p.innings),
          over: Number(p.over),
          bucket: p.bucket,
          points: p.points,
          createdAt: p.created_at,
        },
      });
    } catch (err) {
      await client.query('ROLLBACK');
      if (err?.code === '23505') {
        return res
          .status(409)
          .json({ error: 'You have already submitted a prediction for this over' });
      }
      console.error('POST prediction error:', err);
      return res.status(500).json({ error: 'Failed to save prediction' });
    } finally {
      client.release();
    }
  });

  router.get('/:id/leaderboard', async (req, res) => {
    try {
      const matchRes = await db.query('SELECT id FROM matches WHERE id = $1', [req.params.id]);
      if (matchRes.rowCount === 0) {
        return res.status(404).json({ error: 'Match not found' });
      }
      const leaderboard = await getLeaderboard(db, req.params.id);
      return res.json({ matchId: req.params.id, leaderboard });
    } catch (err) {
      console.error('GET leaderboard error:', err);
      return res.status(500).json({ error: 'Failed to load leaderboard' });
    }
  });

  return router;
}

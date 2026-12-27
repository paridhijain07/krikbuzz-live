import { config } from '../config.js';
import { buildMatchStateFromBalls, generateNextBall } from './engine.js';

export function formatBallRow(row) {
  return {
    matchId: row.match_id,
    seq: Number(row.seq),
    cycle: Number(row.cycle),
    innings: Number(row.innings),
    over: Number(row.over),
    ball: Number(row.ball),
    legal: Boolean(row.legal),
    runs: Number(row.runs),
    extraType: row.extra_type ?? null,
    wicket: Boolean(row.wicket),
    batter: row.batter,
    bowler: row.bowler,
    commentary: row.commentary ?? null,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

export class MatchRunner {
  constructor({
    db,
    matchId = 'demo',
    intervalMs = config.ballIntervalMs,
    onBall = null,
    onOverCompleted = null,
    onInningsCompleted = null,
    leaderCheck = null,
    cycleRetentionCount = config.cycleRetentionCount,
  }) {
    this.db = db;
    this.matchId = matchId;
    this.intervalMs = intervalMs;
    this.onBall = onBall;
    this.onOverCompleted = onOverCompleted;
    this.onInningsCompleted = onInningsCompleted;
    this.leaderCheck = leaderCheck;
    this.cycleRetentionCount = cycleRetentionCount;

    this.state = null;
    this.timer = null;
    this.queue = Promise.resolve();
    this.running = false;
  }

  async loadState() {
    const matchRes = await this.db.query(
      'SELECT id, teams, status, cycle FROM matches WHERE id = $1',
      [this.matchId]
    );
    if (matchRes.rowCount === 0) {
      throw new Error(`Match ${this.matchId} not found`);
    }
    const match = matchRes.rows[0];
    const teams = Array.isArray(match.teams) ? match.teams : ['India', 'Australia'];

    const seqRes = await this.db.query(
      'SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = $1',
      [this.matchId]
    );
    const lastSeq = Number(seqRes.rows[0].max_seq || 0);

    const ballsRes = await this.db.query(
      `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
       FROM balls
       WHERE match_id = $1 AND cycle = $2
       ORDER BY seq ASC`,
      [this.matchId, match.cycle]
    );

    const balls = ballsRes.rows.map(formatBallRow);
    this.state = buildMatchStateFromBalls({
      teams,
      cycle: Number(match.cycle),
      balls,
      lastSeq,
    });
    return this.state;
  }

  async stepOnce({ rng = Math.random } = {}) {
    const run = async () => {
      if (!this.state) {
        await this.loadState();
      }

      const step = generateNextBall(this.state, rng);
      const { ball, nextState, overStarted, overCompleted, inningsCompleted, completedInnings, newCycleStarted } = step;

      const client = await this.db.connect();
      let insertedBall;
      let overTotalRuns = null;
      try {
        await client.query('BEGIN');

        if (newCycleStarted) {
          await client.query('UPDATE matches SET cycle = $1 WHERE id = $2', [
            ball.cycle,
            this.matchId,
          ]);
        }

        // Lock the over row BEFORE persisting the first ball of that over
        if (overStarted) {
          await client.query(
            `INSERT INTO overs (match_id, cycle, innings, over, locked_at)
             VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT (match_id, cycle, innings, over)
             DO UPDATE SET locked_at = COALESCE(overs.locked_at, NOW())`,
            [this.matchId, ball.cycle, ball.innings, ball.over]
          );
        }

        const insertRes = await client.query(
          `INSERT INTO balls (match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at`,
          [
            this.matchId,
            ball.seq,
            ball.cycle,
            ball.innings,
            ball.over,
            ball.ball,
            ball.legal,
            ball.runs,
            ball.extraType,
            ball.wicket,
            ball.batter,
            ball.bowler,
          ]
        );
        insertedBall = formatBallRow(insertRes.rows[0]);

        if (overCompleted) {
          const sumRes = await client.query(
            `SELECT COALESCE(SUM(runs), 0) AS total_runs
             FROM balls
             WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over = $4`,
            [this.matchId, ball.cycle, ball.innings, ball.over]
          );
          overTotalRuns = Number(sumRes.rows[0].total_runs);

          await client.query(
            `INSERT INTO overs (match_id, cycle, innings, over, locked_at, runs)
             VALUES ($1, $2, $3, $4, NOW(), $5)
             ON CONFLICT (match_id, cycle, innings, over)
             DO UPDATE SET locked_at = COALESCE(overs.locked_at, NOW()), runs = EXCLUDED.runs`,
            [this.matchId, ball.cycle, ball.innings, ball.over, overTotalRuns]
          );
        }

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        // Reset cached state so next step reloads cleanly from DB
        this.state = null;
        throw err;
      } finally {
        client.release();
      }

      this.state = nextState;

      // Publish after saving to DB
      if (this.onBall) {
        try {
          await this.onBall(insertedBall);
        } catch (err) {
          console.error('onBall hook error:', err);
        }
      }

      if (overCompleted && this.onOverCompleted) {
        try {
          await this.onOverCompleted({
            matchId: this.matchId,
            cycle: ball.cycle,
            innings: ball.innings,
            over: ball.over,
            runs: overTotalRuns,
          });
        } catch (err) {
          console.error('onOverCompleted hook error:', err);
        }
      }

      if (inningsCompleted && this.onInningsCompleted) {
        try {
          await this.onInningsCompleted({
            matchId: this.matchId,
            cycle: ball.cycle,
            innings: completedInnings,
          });
        } catch (err) {
          console.error('onInningsCompleted hook error:', err);
        }
      }

      if (newCycleStarted && this.cycleRetentionCount > 0) {
        const cutoff = ball.cycle - this.cycleRetentionCount;
        if (cutoff > 0) {
          this.pruneOldCycles(cutoff).catch((err) =>
            console.error('Cycle pruning error:', err)
          );
        }
      }

      return insertedBall;
    };

    const resultPromise = this.queue.then(run, run);
    this.queue = resultPromise.catch(() => {});
    return resultPromise;
  }

  async pruneOldCycles(maxCycleToDelete) {
    await this.db.query(
      'DELETE FROM balls WHERE match_id = $1 AND cycle <= $2',
      [this.matchId, maxCycleToDelete]
    );
    await this.db.query(
      'DELETE FROM overs WHERE match_id = $1 AND cycle <= $2',
      [this.matchId, maxCycleToDelete]
    );
    await this.db.query(
      'DELETE FROM predictions WHERE match_id = $1 AND cycle <= $2',
      [this.matchId, maxCycleToDelete]
    );
  }

  async simulate(count = 1, options = {}) {
    const safeCount = Math.max(1, Math.min(250, Math.floor(Number(count) || 1)));
    const results = [];
    for (let i = 0; i < safeCount; i += 1) {
      const ball = await this.stepOnce(options);
      results.push(ball);
    }
    return results;
  }

  start() {
    if (this.running) return;
    this.running = true;

    const tick = async () => {
      if (!this.running) return;
      try {
        if (this.leaderCheck) {
          const isLeader = await this.leaderCheck();
          if (!isLeader) {
            this.state = null; // Reload from DB if we become leader later
            return;
          }
        }
        await this.stepOnce();
      } catch (err) {
        console.error('Simulator tick error:', err);
      } finally {
        if (this.running) {
          this.timer = setTimeout(tick, this.intervalMs);
        }
      }
    };

    this.timer = setTimeout(tick, this.intervalMs);
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setIntervalMs(ms) {
    const safe = Math.max(300, Math.min(15_000, Math.floor(Number(ms) || 2500)));
    this.intervalMs = safe;
    return this.intervalMs;
  }

  getStatus() {
    return {
      running: this.running,
      intervalMs: this.intervalMs,
    };
  }
}

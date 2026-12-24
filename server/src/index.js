import http from 'node:http';
import { config } from './config.js';
import { CommentaryService } from './ai/commentary.js';
import { defaultLlm } from './ai/llm.js';
import { generateInningsSummary } from './ai/summary.js';
import { createApp } from './app.js';
import { initSchema, pool, seedAdmin, seedDemoMatch } from './db/pool.js';
import { getLeaderboard, scoreOverPredictions } from './routes/predictions.js';
import { SlidingWindowLimiter } from './routes/chat.js';
import { MatchRunner } from './sim/runner.js';
import { WsHub } from './ws/hub.js';
import { RedisFanoutBus } from './ws/redisBus.js';

async function start() {
  await initSchema(pool);
  await seedDemoMatch(pool);
  await seedAdmin(pool);

  let redisBus = null;
  const hub = new WsHub({ db: pool });

  if (config.redisUrl) {
    redisBus = new RedisFanoutBus({ redisUrl: config.redisUrl });
    await redisBus.connect((matchId, payload) => {
      hub.broadcastLocal(matchId, payload);
    });
    hub.onBroadcast = (matchId, payload) => {
      redisBus.publish(matchId, payload).catch((err) => {
        console.error('Redis publish failed, falling back to local broadcast:', err);
        hub.broadcastLocal(matchId, payload);
      });
    };
    console.log('Redis Pub/Sub fan-out and leader lock enabled.');
  }

  const commentary = new CommentaryService({ db: pool, hub, llm: defaultLlm });

  const demoRunner = new MatchRunner({
    db: pool,
    matchId: 'demo',
    intervalMs: config.ballIntervalMs,
    leaderCheck: redisBus
      ? () => redisBus.tryAcquireOrRenewLeader('demo', Math.max(6000, config.ballIntervalMs * 3))
      : null,
    onBall: (ball) => {
      // Broadcast ball immediately; NEVER wait for LLM commentary
      hub.broadcastBall(ball);
      commentary.enqueueBall(ball);
    },
    onOverCompleted: async (overInfo) => {
      const scored = await scoreOverPredictions(pool, overInfo);
      const leaderboard = await getLeaderboard(pool, overInfo.matchId);
      hub.broadcast(overInfo.matchId, {
        type: 'leaderboard',
        matchId: overInfo.matchId,
        cycle: overInfo.cycle,
        innings: overInfo.innings,
        over: overInfo.over,
        actualRuns: scored.actualRuns,
        actualBucket: scored.actualBucket,
        leaderboard,
      });
    },
    onInningsCompleted: async ({ matchId, cycle, innings }) => {
      const summary = await generateInningsSummary({
        db: pool,
        matchId,
        cycle,
        innings,
        llm: defaultLlm,
      });
      if (summary) {
        hub.broadcast(matchId, summary);
      }
    },
  });
  await demoRunner.loadState();

  const runners = new Map([['demo', demoRunner]]);
  const askLimiter = new SlidingWindowLimiter({ maxRequests: 30, windowMs: 60_000 });
  const app = createApp({ db: pool, runners, hub, llm: defaultLlm, askLimiter });
  const server = http.createServer(app);
  hub.attach(server);

  server.listen(config.port, () => {
    console.log(`Krikbuzz server listening on http://localhost:${config.port}`);
    demoRunner.start();
  });

  const shutdown = async () => {
    demoRunner.stop();
    commentary.stop();
    hub.stop();
    if (redisBus) await redisBus.close();
    server.close();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

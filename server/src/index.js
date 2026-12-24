import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { initSchema, pool, seedAdmin, seedDemoMatch } from './db/pool.js';

async function start() {
  await initSchema(pool);
  await seedDemoMatch(pool);
  await seedAdmin(pool);

  const app = createApp({ db: pool });
  const server = http.createServer(app);

  server.listen(config.port, () => {
    console.log(`Krikbuzz server listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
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

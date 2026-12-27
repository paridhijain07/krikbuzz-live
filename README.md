# Krikbuzz Live

**Live Deployment:** https://krikbuzz-live-s2ts.onrender.com  
**Match Centre:** https://krikbuzz-live-s2ts.onrender.com/match/demo  
**Health Check:** https://krikbuzz-live-s2ts.onrender.com/api/health

Real-time T20 cricket match centre built with **React + Vite + Tailwind**, **Node + Express + `ws`**, **PostgreSQL**, optional **Redis** fan-out, and optional **Gemini / Groq** AI.

## Conventions

- `seq` is a Postgres `INTEGER` (a `BIGINT` comes back as a string from `pg`). It only ever increases per match.
- `innings` is `1` or `2`. `over` is numbered from `1`.
- The demo match loops continuously. Each loop is a new `cycle`, and the scoreboard is calculated per cycle.
- Retention policy: `CYCLE_RETENTION_COUNT=20` keeps the latest 20 cycles (~4,800 balls) and prunes older cycles automatically on cycle rollover (preventing ~34,500 balls/day from growing unbounded).

## Architecture

See [docs/architecture.md](docs/architecture.md) for the full diagram, WebSocket 5-step replay protocol, prediction transaction locking, AI grounding verification, and 100k-fan scaling plan.

```
krikbuzz/
  server/
    src/
      routes/      auth.js, matches.js, predictions.js, chat.js, ask.js
      middleware/  auth.js, rateLimit.js
      ws/          hub.js, redisBus.js
      sim/         engine.js, runner.js
      domain/      scoreboard.js, scoring.js
      ai/          llm.js, commentary.js, ask.js, moderation.js, summary.js
      db/          schema.sql, pool.js
    test/          Vitest + Supertest suites (Phases 1–10)
  web/
    src/           components, pages, hooks, context, services, styles
    public/        manifest.webmanifest, sw.js (PWA + Push)
  scripts/         load-test.mjs, reconnect-test.mjs
  docs/            architecture.md
```

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP + WebSocket port |
| `DATABASE_URL` | `postgres://krikbuzz:krikbuzz@localhost:5434/krikbuzz` | PostgreSQL connection string |
| `JWT_SECRET` | *(set a strong secret)* | JWT signing key |
| `ADMIN_EMAIL` | `admin@krikbuzz.live` | Seeded admin email |
| `ADMIN_PASSWORD` | `AdminPassword123!` | Seeded admin password |
| `LLM_API_KEY` | *(optional)* | Gemini or Groq API key (all features fall back cleanly if empty) |
| `LLM_PROVIDER` | `gemini` | `gemini` or `groq` |
| `LLM_MODEL` | *(provider default)* | Override model name |
| `BALL_INTERVAL_MS` | `2500` | Simulator tick interval in milliseconds |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s), comma-separated or `*` |
| `REDIS_URL` | *(optional)* | Enables multi-instance Redis Pub/Sub fan-out & single-leader simulator lock |
| `CYCLE_RETENTION_COUNT` | `20` | Number of recent cycles kept in Postgres (`0` disables pruning) |

## Quick Start (Local)

```bash
# 1. Start PostgreSQL and Redis
docker compose up -d

# 2. Configure environment
cp .env.example .env

# 3. Install dependencies
npm install
cd server && npm install && cd ..
cd web && npm install && cd ..

# 4. Build frontend (served by Express in production) or run Vite dev server
cd web && npm run build && cd ..

# 5. Start server (serves API, /ws, and built web/dist on http://localhost:3000)
cd server && npm start
```

For hot-reload frontend development, run `cd web && npm run dev` alongside the server (`http://localhost:5173` proxies `/api` and `/ws` to `:3000`).

## Test Logins

- **Seeded Admin:** `admin@krikbuzz.live` / `AdminPassword123!` (configured via `ADMIN_EMAIL` and `ADMIN_PASSWORD`)
- **Fan Account:** Sign up at `/signup` (role is always enforced as `fan`).

## Test Commands

```bash
# Server lint + full Vitest + Supertest suite (Phases 1–10)
cd server
npm run lint
npm test

# Frontend lint + production build
cd web
npm run lint
npm run build

# 50-client live WebSocket load test (from repo root)
node scripts/load-test.mjs ws://localhost:3000

# 10-iteration WebSocket reconnect test (from repo root)
node scripts/reconnect-test.mjs ws://localhost:3000
```

## Deployment (Always-On Host)

Includes a multi-stage `Dockerfile` and `render.yaml` blueprint that builds `web/` and runs `server/` as a single always-on web service with `/api/health` health checks and managed PostgreSQL.

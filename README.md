# Krikbuzz Live

Real-time T20 cricket simulation, live WebSocket ball feed, over predictions, leaderboard, moderated fan chat, AI commentary, and grounded match Q&A.

## Conventions

- `seq` is a Postgres `INTEGER` (a `BIGINT` comes back as a string from `pg`). It only ever increases per match.
- `innings` is `1` or `2`. `over` is numbered from `1`.
- The demo match loops. Each loop is a new `cycle`, and the scoreboard is calculated per cycle.

## Local Setup

1. Copy `.env.example` to `.env` and fill in values if needed.
2. Start Postgres (and optional Redis):
   ```bash
   docker compose up -d
   ```
3. Install and run the server:
   ```bash
   cd server
   npm install
   npm run dev
   ```
4. Verify health:
   ```bash
   curl http://localhost:3000/api/health
   ```

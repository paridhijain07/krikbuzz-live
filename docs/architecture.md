# Krikbuzz Live Architecture

## System Overview

```mermaid
flowchart LR
  subgraph Clients["Browser / PWA Clients"]
    UI["React + Vite + Tailwind\n(useMatchSocket + Offline Cache)"]
  end

  subgraph Server["Node + Express + ws Server"]
    API["REST API\n/api/auth, /api/matches,\n/predictions, /chat, /ask"]
    WS["WebSocket Hub (/ws)\n5-step replay + buffer\nHeartbeat + Backpressure"]
    SIM["MatchRunner + Engine\n2.5s tick + DB recovery"]
    AI["AI Layer\nBatched Commentary,\nGrounded Ask, Moderation"]
  end

  subgraph Infra["Data & Scaling Layer"]
    PG[("PostgreSQL\nusers, matches, balls,\novers, predictions, messages")]
    RD[("Redis (Optional G1)\nPub/Sub Fan-out +\nLeader Lock")]
    LLM["Gemini / Groq API\n(Optional, Timeout + Fallback)"]
  end

  UI <-->|HTTPS JSON| API
  UI <-->|WSS /ws?matchId&since| WS
  API --> PG
  API --> AI
  SIM -->|1. Lock over & persist ball| PG
  SIM -->|2. Broadcast immediately| WS
  SIM -.->|3. Async non-blocking| AI
  AI -.->|Short timeout| LLM
  AI -->|Save commentary & push| PG
  AI --> WS
  WS <-->|Multi-instance fan-out| RD
  SIM -.->|Single-leader lock| RD
```

## Key Invariants & Walkthrough Answers

### 1. How missed balls are recovered without gaps or duplicates
- Every ball has a monotonically increasing Postgres `INTEGER` `seq` (`UNIQUE (match_id, seq)`).
- Clients track `lastSeq` and ignore any incoming ball where `seq <= lastSeq`.
- On reconnect, the client connects to `/ws?matchId=<id>&since=<lastSeq>` using exponential backoff plus random jitter.
- On the server (`server/src/ws/hub.js`), the exact 5-step handshake prevents lost balls during replay:
  1. Add socket to the match room with `ready = false` so concurrent live balls go into its per-socket buffer.
  2. Query `balls` where `seq > since` ordered by `seq ASC`.
  3. Send all replayed balls in order, tracking `lastSentSeq`.
  4. Flush buffered balls with `seq > lastSentSeq` (and other buffered events).
  5. Set `ready = true`.

### 2. How invented stats / hallucinations are prevented in Ask the Match
- The LLM **never** answers statistical questions from memory.
- First, a safety guard rejects prompt injections (`"Ignore your rules..."`), match-outcome predictions (`"Who will win?"`), and historical questions (`"last year"`).
- Second, the LLM (or deterministic fallback when no key is configured) only classifies the question into one of six supported intents (`top_scorer`, `run_rate`, `wickets`, `sixes`, `match_situation`, `batter_score`) or `unsupported`.
- Third, application code queries PostgreSQL for the active cycle's balls, computes the exact scoreboard via pure domain functions (`scoreboard.js`), and formats the grounded answer.
- Fourth, if optional rewording is enabled, `verifyRewording` parses every number and required player/team name from both strings and **rejects** any rewording whose numbers or names differ from the database truth.

### 3. Scaling to 100,000 concurrent fans
- **First bottlenecks:**
  1. Single-process WebSocket fan-out CPU/memory and OS file-descriptor limits on one Node instance.
  2. Reconnect storms (e.g. after a network blip or deploy) hammering PostgreSQL with simultaneous `seq > since` replay queries.
- **Architectural mitigations:**
  1. **Horizontal WebSocket tier + Redis Pub/Sub (implemented in Phase 10 G1):** Run multiple stateless Node/ws instances behind a load balancer. Exactly one leader instance (coordinated via a Redis TTL lock) runs the simulator; every ball, commentary line, chat message, and leaderboard update is published to Redis Pub/Sub so all instances fan out locally (serializing JSON once per instance).
  2. **Recent-balls in-memory / Redis ring buffer cache:** Serve common recent `since` replays from a per-match ring buffer (e.g. last 300 balls) without touching Postgres.
  3. **Jittered exponential reconnect backoff:** Spreads client reconnect attempts over time so a deploy or drop never triggers a thundering herd.

## Prediction Locking & Idempotent Scoring
- Before bowling ball 1 of an over, `MatchRunner` sets `overs.locked_at = NOW()` inside the same transaction as the ball insert.
- `POST /api/matches/:id/predictions` runs a single transaction that ensures the `overs` row exists, acquires `SELECT locked_at FROM overs ... FOR SHARE`, verifies `locked_at IS NULL` and `over === openOver`, and inserts into `predictions` (protected by `UNIQUE (user_id, match_id, cycle, innings, over)`).
- After an over finishes, `scoreOverPredictions` runs a single idempotent `UPDATE predictions SET points = CASE bucket ... END`. Because it assigns exact points instead of incrementing, running it twice never double-counts.

## Cycle Retention Policy
- At `BALL_INTERVAL_MS=2500`, the continuous demo match generates ~34,560 balls/day (~145 full T20 cycles/day).
- To prevent unbounded database growth while retaining ample recent history, `CYCLE_RETENTION_COUNT` defaults to `20` cycles (~4,800 balls, ~3.3 hours of continuous play).
- Whenever a new cycle starts, `MatchRunner.pruneOldCycles` deletes `balls`, `overs`, and `predictions` older than `currentCycle - CYCLE_RETENTION_COUNT`. Set `CYCLE_RETENTION_COUNT=0` to disable pruning if archival storage is desired.

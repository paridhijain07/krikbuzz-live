# Krikbuzz Live — Architecture

## System Diagram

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
    LLM["Gemini 2.5 Flash / Groq\n(Timeout + Fallback)"]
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

## Data Model

| Table | Key Columns | Constraints & Indexes |
|---|---|---|
| `users` | `id`, `email`, `name`, `password_hash`, `role`, `created_at` | `UNIQUE (email)`, signup always enforces `role = 'fan'` |
| `matches` | `id` (`TEXT PK`), `teams` (`JSONB`), `status`, `cycle` | Looping `demo` match increments `cycle` per full match |
| `balls` | `match_id`, `seq` (`INTEGER`), `cycle`, `innings`, `over`, `ball`, `legal`, `runs`, `extra_type`, `wicket`, `batter`, `bowler`, `commentary`, `created_at` | `UNIQUE (match_id, seq)`, `INDEX (match_id, cycle, seq)` |
| `overs` | `match_id`, `cycle`, `innings`, `over`, `locked_at`, `runs` | `UNIQUE (match_id, cycle, innings, over)` |
| `predictions` | `user_id`, `match_id`, `cycle`, `innings`, `over`, `bucket`, `points` | `UNIQUE (user_id, match_id, cycle, innings, over)`, `CHECK (bucket IN ('0-5','6-10','11+'))` |
| `messages` | `id`, `match_id`, `user_id`, `text`, `created_at` | `INDEX (match_id, created_at DESC)` |

## Key Design Decisions & Trade-offs

1. **Zero-gap WebSocket reconnects (`server/src/ws/hub.js`):**
   - Exact 5-step handshake: register socket in room with `ready = false` (buffering concurrent live balls) → query `balls` where `seq > since` → send replay in order → flush buffered balls with `seq > lastSentSeq` → set `ready = true`.
   - Trade-off: Slight per-socket buffer memory during replay in exchange for guaranteed zero lost balls or duplicates.
   - Verified on live Render deployment: **50 clients, `clientsWithGaps: 0`, `worstSpreadMs: 39`**.
2. **Race-free over locking & idempotent scoring (`server/src/routes/predictions.js`):**
   - Prediction writes run in a single transaction that ensures the `overs` row exists, acquires `SELECT locked_at FROM overs ... FOR SHARE`, verifies `locked_at IS NULL`, and inserts with a composite `UNIQUE` constraint.
   - Scoring runs a single idempotent `UPDATE predictions SET points = CASE bucket ... END` (absolute assignment, never `points +`), so re-running never double-counts.
3. **Zero-hallucination AI grounding (`server/src/ai/ask.js`, `server/src/ai/commentary.js`):**
   - Commentary runs asynchronously after ball broadcast, batched (3 balls/call) with only each ball's fields and automatic template fallback on timeout/rate limit.
   - Ask uses the LLM only to classify into 6 fixed intents (or `unsupported`); answers are computed strictly from PostgreSQL, prompt injections are blocked up front, and any rewording with altered numbers/names is rejected.
4. **Cycle retention policy (`CYCLE_RETENTION_COUNT=20`):**
   - At 2.5s/ball (~34,560 balls/day), keeping the latest 20 cycles (~4,800 balls) caps database size while preserving recent history; older cycles prune automatically on rollover.
5. **Scaling to 100,000 concurrent fans:**
   - First bottlenecks: single-process WebSocket fan-out limits, then reconnect storms hitting PostgreSQL.
   - Mitigations: horizontal stateless WS instances coordinated via **Redis Pub/Sub + single-leader simulator lock** (`server/src/ws/redisBus.js`), an in-memory/Redis recent-balls replay cache, and jittered exponential reconnect backoff (`web/src/hooks/useMatchSocket.js`).

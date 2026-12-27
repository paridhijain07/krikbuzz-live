import { WebSocket, WebSocketServer } from 'ws';
import { formatBallRow } from '../sim/runner.js';

const DEFAULT_PING_INTERVAL_MS = 30_000;
const DEFAULT_MAX_BUFFERED_BYTES = 256 * 1024;
const HARD_MAX_BUFFERED_BYTES = 2 * 1024 * 1024;
const MAX_PENDING_BUFFER = 5000;

export class WsHub {
  constructor({
    db,
    pingIntervalMs = DEFAULT_PING_INTERVAL_MS,
    maxBufferedBytes = DEFAULT_MAX_BUFFERED_BYTES,
    logSendTime = true,
    onBroadcast = null,
  }) {
    this.db = db;
    this.pingIntervalMs = pingIntervalMs;
    this.maxBufferedBytes = maxBufferedBytes;
    this.logSendTime = logSendTime;
    this.onBroadcast = onBroadcast;

    this.wss = new WebSocketServer({ noServer: true });
    this.rooms = new Map(); // matchId -> Set<ClientRecord>
    this.heartbeatTimer = null;
  }

  attach(httpServer) {
    httpServer.on('upgrade', (req, socket, head) => {
      try {
        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        if (url.pathname !== '/ws') {
          socket.destroy();
          return;
        }
        this.wss.handleUpgrade(req, socket, head, (ws) => {
          this.handleConnection(ws, url);
        });
      } catch {
        socket.destroy();
      }
    });

    this.startHeartbeat();
  }

  startHeartbeat() {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const client of [...room]) {
          if (client.ws.readyState !== WebSocket.OPEN) {
            this.removeClient(client);
            continue;
          }

          if (!client.isAlive) {
            client.ws.terminate();
            this.removeClient(client);
            continue;
          }

          if (client.ws.bufferedAmount > this.maxBufferedBytes) {
            client.highBackpressureCount += 1;
            if (client.highBackpressureCount >= 2) {
              client.ws.terminate();
              this.removeClient(client);
              continue;
            }
          } else {
            client.highBackpressureCount = 0;
          }

          client.isAlive = false;
          try {
            client.ws.ping();
          } catch {
            client.ws.terminate();
            this.removeClient(client);
          }
        }
      }
    }, this.pingIntervalMs);
    this.heartbeatTimer.unref?.();
  }

  stop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const room of this.rooms.values()) {
      for (const client of [...room]) {
        try {
          client.ws.close(1001, 'Server shutting down');
        } catch {
          // ignore
        }
      }
      room.clear();
    }
    this.rooms.clear();
    this.wss.close();
  }

  getRoom(matchId) {
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    return room;
  }

  getViewerCount(matchId) {
    const room = this.rooms.get(matchId);
    return room ? room.size : 0;
  }

  removeClient(client) {
    const room = this.rooms.get(client.matchId);
    if (room) {
      room.delete(client);
      if (room.size === 0) {
        this.rooms.delete(client.matchId);
      }
    }
  }

  async handleConnection(ws, url) {
    const matchId = (url.searchParams.get('matchId') || 'demo').trim();
    const sinceRaw = url.searchParams.get('since') ?? '0';
    const sinceNum = Number(sinceRaw);
    const since = Number.isInteger(sinceNum) && sinceNum >= 0 ? sinceNum : 0;

    // Step 1: Add the socket to the room with ready = false. New balls go into its buffer.
    const client = {
      ws,
      matchId,
      ready: false,
      buffer: [],
      isAlive: true,
      highBackpressureCount: 0,
      lastBufferedAmount: 0,
    };

    const room = this.getRoom(matchId);
    room.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    try {
      // Step 2: Query balls where seq > since.
      const ballsRes = await this.db.query(
        `SELECT match_id, seq, cycle, innings, over, ball, legal, runs, extra_type, wicket, batter, bowler, commentary, created_at
         FROM balls
         WHERE match_id = $1 AND seq > $2
         ORDER BY seq ASC`,
        [matchId, since]
      );

      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      // Step 3: Send them in order.
      let lastSentSeq = since;
      for (const row of ballsRes.rows) {
        if (ws.readyState !== WebSocket.OPEN) {
          this.removeClient(client);
          return;
        }
        const ball = formatBallRow(row);
        const payload = JSON.stringify({ type: 'ball', ...ball });
        ws.send(payload);
        lastSentSeq = ball.seq;
      }

      // Step 4: Send buffered balls with seq above the last one sent (and other buffered events).
      while (client.buffer.length > 0) {
        if (ws.readyState !== WebSocket.OPEN) {
          this.removeClient(client);
          return;
        }
        const item = client.buffer.shift();
        if (item.payload.type === 'ball') {
          if (item.payload.seq > lastSentSeq) {
            ws.send(item.raw);
            lastSentSeq = item.payload.seq;
          }
        } else {
          ws.send(item.raw);
        }
      }

      // Step 5: Set ready = true.
      client.ready = true;
    } catch (err) {
      console.error('WebSocket replay error:', err);
      this.removeClient(client);
      try {
        ws.close(1011, 'Replay failed');
      } catch {
        // ignore
      }
    }
  }

  broadcastLocal(matchId, payload) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return { sentCount: 0, serverSendTimeMs: 0 };

    // Serialise once, send to all
    const raw = JSON.stringify(payload);
    const startMs = Date.now();
    let sentCount = 0;

    for (const client of [...room]) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        continue;
      }

      if (!client.ready) {
        if (client.buffer.length < MAX_PENDING_BUFFER) {
          client.buffer.push({ payload, raw });
        } else {
          client.ws.terminate();
          this.removeClient(client);
        }
        continue;
      }

      // Drop slow clients whose bufferedAmount keeps growing
      const buffered = client.ws.bufferedAmount;
      if (
        buffered > HARD_MAX_BUFFERED_BYTES ||
        (buffered > this.maxBufferedBytes && buffered >= client.lastBufferedAmount)
      ) {
        client.highBackpressureCount += 1;
        if (buffered > HARD_MAX_BUFFERED_BYTES || client.highBackpressureCount >= 3) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
      } else {
        client.highBackpressureCount = 0;
      }
      client.lastBufferedAmount = buffered;

      try {
        client.ws.send(raw);
        sentCount += 1;
      } catch {
        client.ws.terminate();
        this.removeClient(client);
      }
    }

    const serverSendTimeMs = Date.now() - startMs;
    if (this.logSendTime && payload.type === 'ball') {
      const totalDelayMs = payload.createdAt
        ? Date.now() - Date.parse(payload.createdAt)
        : 0;
      console.log(
        `[ws] ball seq=${payload.seq} match=${matchId} clients=${sentCount} fanoutMs=${serverSendTimeMs} delayMs=${totalDelayMs}`
      );
    }

    return { sentCount, serverSendTimeMs };
  }

  broadcast(matchId, payload) {
    if (this.onBroadcast) {
      return this.onBroadcast(matchId, payload);
    }
    return this.broadcastLocal(matchId, payload);
  }

  broadcastBall(ball) {
    return this.broadcast(ball.matchId, { type: 'ball', ...ball });
  }
}

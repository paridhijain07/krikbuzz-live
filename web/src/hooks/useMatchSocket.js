import { useEffect, useRef, useState } from 'react';
import { getWsBaseUrl } from '../services/api.js';

const STORAGE_PREFIX = 'krikbuzz_offline_balls_';

function loadCachedBalls(matchId) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${matchId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedBalls(matchId, balls) {
  try {
    // Keep latest 300 balls for offline scorecard viewing
    localStorage.setItem(`${STORAGE_PREFIX}${matchId}`, JSON.stringify(balls.slice(-300)));
  } catch {
    // ignore quota errors
  }
}

export function useMatchSocket(
  matchId,
  { onChat, onLeaderboard, onSummary, onWicket, onPoll, onSimStatus } = {}
) {
  const [balls, setBalls] = useState(() => loadCachedBalls(matchId));
  const [status, setStatus] = useState('connecting'); // connecting | live | reconnecting | offline
  const [lastSeq, setLastSeq] = useState(() => {
    const cached = loadCachedBalls(matchId);
    return cached.length > 0 ? cached[cached.length - 1].seq : 0;
  });

  const lastSeqRef = useRef(lastSeq);
  const callbacksRef = useRef({ onChat, onLeaderboard, onSummary, onWicket, onPoll, onSimStatus });
  callbacksRef.current = { onChat, onLeaderboard, onSummary, onWicket, onPoll, onSimStatus };

  useEffect(() => {
    const cached = loadCachedBalls(matchId);
    setBalls(cached);
    const maxSeq = cached.length > 0 ? cached[cached.length - 1].seq : 0;
    lastSeqRef.current = maxSeq;
    setLastSeq(maxSeq);

    let ws = null;
    let reconnectTimer = null;
    let attempt = 0;
    let disposed = false;

    const scheduleReconnect = () => {
      if (disposed) return;
      setStatus(navigator.onLine ? 'reconnecting' : 'offline');
      const baseDelay = Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4));
      const jitter = Math.floor(Math.random() * 600);
      attempt += 1;
      reconnectTimer = setTimeout(connect, baseDelay + jitter);
    };

    const connect = () => {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
      const url = `${getWsBaseUrl()}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setStatus('live');
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ball') {
          // Strict de-duplication: ignore seq <= lastSeq
          if (typeof msg.seq !== 'number' || msg.seq <= lastSeqRef.current) {
            return;
          }
          lastSeqRef.current = msg.seq;
          setLastSeq(msg.seq);

          setBalls((prev) => {
            if (prev.some((b) => b.seq === msg.seq)) return prev;
            const next = [...prev, msg];
            saveCachedBalls(matchId, next);
            return next;
          });

          // Live wicket notification trigger (ignore replayed old balls)
          if (msg.wicket && Date.now() - Date.parse(msg.createdAt) < 10_000) {
            callbacksRef.current.onWicket?.(msg);
          }
          return;
        }

        if (msg.type === 'commentary') {
          setBalls((prev) => {
            const idx = prev.findIndex((b) => b.seq === msg.seq);
            if (idx === -1) return prev;
            const next = [...prev];
            next[idx] = { ...next[idx], commentary: msg.commentary };
            saveCachedBalls(matchId, next);
            return next;
          });
          return;
        }

        if (msg.type === 'chat') {
          callbacksRef.current.onChat?.(msg);
          return;
        }

        if (msg.type === 'leaderboard') {
          callbacksRef.current.onLeaderboard?.(msg);
          return;
        }

        if (msg.type === 'innings_summary') {
          callbacksRef.current.onSummary?.(msg);
          return;
        }

        if (msg.type === 'poll') {
          callbacksRef.current.onPoll?.(msg);
          return;
        }

        if (msg.type === 'sim_status') {
          callbacksRef.current.onSimStatus?.(msg);
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        scheduleReconnect();
      };

      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // ignore
        }
      };
    };

    const handleOnline = () => {
      if (disposed) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      attempt = 0;
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        connect();
      }
    };

    const handleOffline = () => {
      if (disposed) return;
      setStatus('offline');
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    connect();

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [matchId]);

  return { balls, status, lastSeq };
}

import WebSocket from 'ws';

const base = process.argv[2] ?? 'ws://localhost:3000';
const N = Number(process.env.CLIENTS || 50);
const DURATION_MS = Number(process.env.DURATION_MS || 60_000);
const arrivals = new Map(); // seq -> receive times
const seen = Array.from({ length: N }, () => []);

const sockets = seen.map((list, i) => {
  const ws = new WebSocket(`${base}/ws?matchId=demo&since=0`);
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.type !== 'ball') return;
    list.push(m.seq);
    // count only live balls, not the replay
    if (Date.now() - Date.parse(m.createdAt) < 2000) {
      if (!arrivals.has(m.seq)) arrivals.set(m.seq, []);
      arrivals.get(m.seq).push(Date.now());
    }
  });
  ws.on('error', (e) => console.error(i, e.message));
  return ws;
});

setTimeout(() => {
  const gaps = seen.filter((l) => l.some((s, i) => i && s !== l[i - 1] + 1)).length;
  const full = [...arrivals.values()].filter((t) => t.length === N);
  const spread = Math.max(0, ...full.map((t) => Math.max(...t) - Math.min(...t)));
  console.log({ clientsWithGaps: gaps, liveBallsToAll: full.length, worstSpreadMs: spread });
  sockets.forEach((s) => s.close());
  process.exit(gaps || !full.length ? 1 : 0);
}, DURATION_MS);

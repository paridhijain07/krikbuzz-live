import WebSocket from 'ws';

const base = process.argv[2] ?? 'ws://localhost:3000';
const ITERATIONS = Number(process.env.ITERATIONS || 10);
const DISCONNECT_MS = Number(process.env.DISCONNECT_MS || 20_000);
const WAIT_LIVE_BALLS = Number(process.env.WAIT_LIVE_BALLS || 2);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectAndReceive(since, minBalls, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${base}/ws?matchId=demo&since=${since}`);
    const received = [];
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error(`Timed out waiting for ${minBalls} balls after since=${since}; got ${received.length}`));
    }, timeoutMs);

    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.type !== 'ball') return;
      received.push(m.seq);
      if (received.length >= minBalls) {
        clearTimeout(timer);
        ws.close();
        resolve(received);
      }
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function run() {
  console.log(`Running ${ITERATIONS} reconnect cycles (disconnect ${DISCONNECT_MS}ms) against ${base}...`);
  const initial = await connectAndReceive(0, 1);
  let lastSeq = initial[initial.length - 1];

  for (let i = 1; i <= ITERATIONS; i += 1) {
    await sleep(DISCONNECT_MS);
    const seqs = await connectAndReceive(lastSeq, WAIT_LIVE_BALLS + 1);

    for (let j = 0; j < seqs.length; j += 1) {
      const expected = lastSeq + j + 1;
      if (seqs[j] !== expected) {
        throw new Error(
          `Iteration ${i} failed: expected seq ${expected}, got ${seqs[j]} (list: ${seqs.join(',')})`
        );
      }
    }
    lastSeq = seqs[seqs.length - 1];
    console.log(`Iteration ${i}/${ITERATIONS} OK — received ${seqs.length} balls up to seq ${lastSeq}`);
  }

  console.log('All reconnect iterations passed with zero gaps or duplicates!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

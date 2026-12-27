import { defaultLlm } from './llm.js';

export function buildTemplateCommentary(ball) {
  const overLabel = `${ball.over}.${ball.ball}`;
  const pick = (list) => list[Math.abs(Number(ball.seq) || 0) % list.length];

  if (ball.wicket) {
    return pick([
      `WICKET! ${ball.bowler} gets the breakthrough — ${ball.batter} departs on ${overLabel}!`,
      `OUT! Big moment as ${ball.bowler} sends ${ball.batter} back to the dugout on ${overLabel}!`,
      `Struck! ${ball.bowler} outfoxes ${ball.batter} and breaks the stand on ${overLabel}!`,
    ]);
  }
  if (ball.extraType === 'wide') {
    return pick([
      `Wide signaled from ${ball.bowler}; drifts down leg for ${ball.runs} extra.`,
      `Strays outside off — wide called against ${ball.bowler}, ${ball.runs} added.`,
    ]);
  }
  if (ball.extraType === 'noball') {
    return `No-ball from ${ball.bowler} (${overLabel})! ${ball.runs} run${ball.runs === 1 ? '' : 's'} taken and a free hit coming up.`;
  }
  if (ball.runs === 6) {
    return pick([
      `SIX! ${ball.batter} launches ${ball.bowler} high over the ropes!`,
      `Clean strike! ${ball.batter} sends ${ball.bowler} sailing into the stands for six!`,
      `MAXIMUM! ${ball.batter} picks the length early and dispatches ${ball.bowler} over mid-wicket!`,
    ]);
  }
  if (ball.runs === 4) {
    return pick([
      `FOUR! ${ball.batter} punches ${ball.bowler} cleanly through the gap!`,
      `Cracking boundary — ${ball.batter} leans into the drive and beats the infield for four!`,
      `FOUR! Short and punished by ${ball.batter}, racing away to the fence!`,
    ]);
  }
  if (ball.runs === 0) {
    return pick([
      `Good length on off stump, defended back down the pitch.`,
      `Tight line from ${ball.bowler}, no room to free the arms.`,
      `Beaten past the outside edge — dot ball keeps the pressure on.`,
      `Punched straight to cover, no run available.`,
    ]);
  }
  if (ball.runs === 1) {
    return pick([
      `Tucked off the pads to deep square leg for a quick single.`,
      `Pushed neatly into the covers to rotate the strike.`,
      `Nudged toward mid-on and they scamper through for one.`,
      `Guided past point for an easy single.`,
    ]);
  }
  return pick([
    `Driven into the deep — good running brings back ${ball.runs} runs.`,
    `Worked cleanly into the gap on the leg side for ${ball.runs}.`,
    `Placed wide of the sweeper, comfortable ${ball.runs} added to the total.`,
  ]);
}

function parseBatchJson(text) {
  if (!text) return null;
  try {
    const cleaned = text.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // ignore parse failure
  }
  return null;
}

export class CommentaryService {
  constructor({
    db,
    hub = null,
    llm = defaultLlm,
    batchSize = 3,
    flushDelayMs = 1200,
    timeoutMs = 4500,
  }) {
    this.db = db;
    this.hub = hub;
    this.llm = llm;
    this.batchSize = batchSize;
    this.flushDelayMs = flushDelayMs;
    this.timeoutMs = timeoutMs;

    this.pending = [];
    this.flushTimer = null;
    this.inFlight = Promise.resolve();
  }

  enqueueBall(ball) {
    // Non-blocking: returns immediately so ball broadcast is NEVER delayed
    this.pending.push(ball);
    if (this.pending.length >= this.batchSize) {
      this.triggerFlush();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        this.triggerFlush();
      }, this.flushDelayMs);
      this.flushTimer.unref?.();
    }
  }

  triggerFlush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.pending.length === 0) return this.inFlight;
    const batch = this.pending.splice(0, this.batchSize);
    this.inFlight = this.inFlight.then(
      () => this.processBatch(batch),
      () => this.processBatch(batch)
    );
    return this.inFlight;
  }

  async processBatch(batch) {
    if (!batch.length) return;

    let llmMap = null;
    if (this.llm && this.llm.isConfigured()) {
      // Send ONLY each ball's own data in the prompt
      const ballPayloads = batch.map((b) => ({
        seq: b.seq,
        over: b.over,
        ball: b.ball,
        batter: b.batter,
        bowler: b.bowler,
        runs: b.runs,
        extraType: b.extraType,
        wicket: b.wicket,
      }));

      try {
        const raw = await this.llm.generateText({
          systemPrompt:
            'You are a concise T20 cricket commentator. Given JSON balls, return ONLY a JSON object mapping each ball seq (as string key) to a punchy 1-sentence commentary using ONLY the facts in that ball. Never invent match scores, totals, or dismissals like "for a duck". No markdown.',
          userPrompt: JSON.stringify(ballPayloads),
          timeoutMs: this.timeoutMs,
          maxTokens: 320,
          temperature: 0.4,
        });
        llmMap = parseBatchJson(raw);
      } catch {
        llmMap = null;
      }
    }

    for (const ball of batch) {
      const candidate = llmMap?.[String(ball.seq)];
      const commentary =
        typeof candidate === 'string' && candidate.trim().length >= 8 && candidate.trim().length <= 240
          ? candidate.trim()
          : buildTemplateCommentary(ball);

      try {
        await this.db.query(
          'UPDATE balls SET commentary = $1 WHERE match_id = $2 AND seq = $3',
          [commentary, ball.matchId, ball.seq]
        );
      } catch (err) {
        console.error('Failed to persist commentary:', err);
      }

      if (this.hub) {
        this.hub.broadcast(ball.matchId, {
          type: 'commentary',
          matchId: ball.matchId,
          seq: ball.seq,
          commentary,
        });
      }
    }
  }

  stop() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.pending = [];
  }
}

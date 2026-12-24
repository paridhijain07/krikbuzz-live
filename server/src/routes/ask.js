import express from 'express';
import { answerMatchQuestion } from '../ai/ask.js';
import { defaultLlm } from '../ai/llm.js';

export function createAskRouter({ db, llm = defaultLlm, rateLimiter = null }) {
  const router = express.Router({ mergeParams: true });

  router.post('/:id/ask', async (req, res) => {
    try {
      if (rateLimiter) {
        const key = req.ip || 'anonymous';
        const allowed = rateLimiter.consume(key);
        if (!allowed.allowed) {
          res.setHeader('Retry-After', String(Math.ceil(allowed.retryAfterMs / 1000)));
          return res.status(429).json({ error: 'Too many questions. Please wait a moment.' });
        }
      }

      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (question.length < 2 || question.length > 250) {
        return res
          .status(400)
          .json({ error: 'Question must be between 2 and 250 characters' });
      }

      const result = await answerMatchQuestion({
        db,
        matchId: req.params.id,
        question,
        llm,
        allowReword: Boolean(req.body?.reword),
      });

      if (!result) {
        return res.status(404).json({ error: 'Match not found' });
      }

      return res.json(result);
    } catch (err) {
      console.error('POST /api/matches/:id/ask error:', err);
      return res.status(500).json({ error: 'Failed to answer question' });
    }
  });

  return router;
}

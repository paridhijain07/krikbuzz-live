import { SlidingWindowLimiter } from '../routes/chat.js';

export function createRateLimitMiddleware({
  maxRequests = 30,
  windowMs = 60_000,
  message = 'Too many requests, please try again later.',
  keyFn = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
} = {}) {
  const limiter = new SlidingWindowLimiter({ maxRequests, windowMs });

  return (req, res, next) => {
    const result = limiter.consume(String(keyFn(req)));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
      return res.status(429).json({ error: message, retryAfterMs: result.retryAfterMs });
    }
    return next();
  };
}

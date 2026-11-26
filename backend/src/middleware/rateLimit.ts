import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const message = (msg: string) => ({ success: false, error: { code: 'RATE_LIMITED', message: msg } });

export const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: message('Too many requests. Please slow down and try again shortly.'),
  skip: (req) => req.path === '/health',
});

/** Strict limiter for credential endpoints to slow down brute-force attempts. */
export const authLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: message('Too many sign-in attempts. Please wait a few minutes and try again.'),
});

import rateLimit from 'express-rate-limit';
import { env, isTest } from '../config/env';

/** Global limiter — generous; tests disable it to avoid flakiness. */
export const globalRateLimit = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: isTest ? 0 : env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
});

/** Stricter limiter for auth endpoints to blunt credential-stuffing. */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 0 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } },
});

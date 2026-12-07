import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './http.js';

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Small in-memory sliding-window limiter. Adequate for a single-process
 * deployment; swap for Redis when the API is horizontally scaled.
 */
export function rateLimit(options: {
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
  message?: string;
}) {
  const buckets = new Map<string, Bucket>();
  let lastSweep = Date.now();

  return (req: Request, _res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (now - lastSweep > options.windowMs) {
      for (const [key, bucket] of buckets) if (bucket.resetAt < now) buckets.delete(key);
      lastSweep = now;
    }

    const key = options.key ? options.key(req) : req.ip || 'unknown';
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > options.max) {
      next(
        new HttpError(
          429,
          options.message ?? 'Too many attempts. Please wait a moment and try again.',
          'rate_limited',
        ),
      );
      return;
    }
    next();
  };
}

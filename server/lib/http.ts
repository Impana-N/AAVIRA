import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';

export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new HttpError(400, message, 'bad_request', details);
export const unauthorized = (message = 'Please sign in to continue.') =>
  new HttpError(401, message, 'unauthorized');
export const forbidden = (message = 'You do not have access to this resource.') =>
  new HttpError(403, message, 'forbidden');
export const notFoundError = (message = 'We could not find what you were looking for.') =>
  new HttpError(404, message, 'not_found');
export const conflict = (message: string, details?: unknown) =>
  new HttpError(409, message, 'conflict', details);
export const unprocessable = (message: string, details?: unknown) =>
  new HttpError(422, message, 'validation_error', details);

/** Validate a request payload against a Zod schema, throwing a 422 on failure. */
export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw unprocessable(
      'Please check the highlighted fields.',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export function pagination(query: Record<string, unknown>, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? '1'), 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(String(query.limit ?? defaultLimit), 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function pageMeta(total: number, page: number, limit: number) {
  return { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details ?? undefined },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'validation_error',
        message: 'Please check the highlighted fields.',
        details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }

  const anyErr = err as { type?: string; status?: number; message?: string };
  if (anyErr?.type === 'entity.too.large') {
    res.status(413).json({
      error: { code: 'payload_too_large', message: 'That file is too large. Please use a smaller image.' },
    });
    return;
  }

  if (anyErr?.status === 400 && anyErr?.message?.includes('JSON')) {
    res.status(400).json({ error: { code: 'bad_request', message: 'Malformed request body.' } });
    return;
  }

  console.error('[api] unhandled error', {
    path: req.path,
    method: req.method,
    message: anyErr?.message,
    stack: (err as Error)?.stack,
  });
  res.status(500).json({
    error: { code: 'internal_error', message: 'Something went wrong on our side. Please try again.' },
  });
}

/** Wrap an async handler so rejected promises reach the error middleware. */
export function handler<T extends Request>(fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as T, res, next)).catch(next);
  };
}

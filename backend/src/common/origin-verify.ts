import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const ORIGIN_VERIFY_HEADER = 'x-origin-verify';
const HEALTH_PATHS = new Set(['/health', '/api/v1/health']);

export function secretsMatch(expected: string, received: string | undefined): boolean {
  if (!received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Rejects requests that did not come through the CDN, which adds a shared secret header.
 * Health checks stay open so the container healthcheck can reach them locally.
 * When no secret is configured (local development) every request passes.
 */
export function originVerifyMiddleware(secret: string | undefined) {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (!secret || HEALTH_PATHS.has(request.path)) return next();
    const header = request.headers[ORIGIN_VERIFY_HEADER];
    if (secretsMatch(secret, Array.isArray(header) ? header[0] : header)) return next();
    response.status(403).json({ statusCode: 403, error: 'Forbidden', message: 'Direct access is not allowed' });
  };
}

export function parseAllowedOrigins(value: string | undefined): string[] {
  const origins = (value ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
  return origins.length > 0 ? origins : ['http://localhost:5173'];
}

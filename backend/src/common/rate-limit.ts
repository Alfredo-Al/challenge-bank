import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * Per-client limit for the endpoints that reserve stock or charge a card: enough for a customer who retries,
 * low enough to stop card testing and stock hoarding.
 */
export const RATE_LIMIT = { windowMs: 60_000, limit: 10 } as const;

/**
 * Fixed-window counter per client IP and route, kept in memory: the API runs as a single instance. The client IP
 * comes from the one trusted proxy hop (`trust proxy` in main.ts), so it cannot be spoofed with X-Forwarded-For.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const now = Date.now();
    const key = `${request.ip}|${request.method}|${request.baseUrl}${request.path}`;
    const window = this.windows.get(key);

    if (!window || window.resetAt <= now) {
      this.dropExpired(now);
      this.windows.set(key, { count: 1, resetAt: now + RATE_LIMIT.windowMs });
      return true;
    }
    window.count += 1;
    if (window.count <= RATE_LIMIT.limit) return true;

    http.getResponse<Response>().setHeader('Retry-After', Math.ceil((window.resetAt - now) / 1000));
    throw new HttpException('Too many attempts, please wait a minute and try again', HttpStatus.TOO_MANY_REQUESTS);
  }

  private dropExpired(now: number): void {
    for (const [key, window] of this.windows) if (window.resetAt <= now) this.windows.delete(key);
  }
}

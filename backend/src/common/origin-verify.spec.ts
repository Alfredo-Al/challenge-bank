import { jest } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';
import { originVerifyMiddleware, parseAllowedOrigins, secretsMatch } from './origin-verify.js';

const SECRET = 'a'.repeat(48);

function run(secret: string | undefined, path: string, header?: string | string[]) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const next = jest.fn();
  const request = { path, headers: header === undefined ? {} : { 'x-origin-verify': header } } as unknown as Request;
  originVerifyMiddleware(secret)(request, { status } as unknown as Response, next as unknown as NextFunction);
  return { next, status, json };
}

describe('secretsMatch', () => {
  it('accepts an identical secret', () => expect(secretsMatch(SECRET, SECRET)).toBe(true));
  it('rejects a missing value', () => expect(secretsMatch(SECRET, undefined)).toBe(false));
  it('rejects a value of different length', () => expect(secretsMatch(SECRET, 'short')).toBe(false));
  it('rejects a different value of the same length', () => expect(secretsMatch(SECRET, 'b'.repeat(48))).toBe(false));
});

describe('originVerifyMiddleware', () => {
  it('lets every request through when no secret is configured', () => {
    expect(run(undefined, '/api/v1/products').next).toHaveBeenCalled();
  });

  it('lets health checks through without the header', () => {
    expect(run(SECRET, '/health').next).toHaveBeenCalled();
    expect(run(SECRET, '/api/v1/health').next).toHaveBeenCalled();
  });

  it('lets requests with the correct header through', () => {
    expect(run(SECRET, '/api/v1/products', SECRET).next).toHaveBeenCalled();
  });

  it('uses the first value when the header is repeated', () => {
    expect(run(SECRET, '/api/v1/products', [SECRET, 'other']).next).toHaveBeenCalled();
  });

  it('answers 403 when the header is missing or wrong', () => {
    for (const header of [undefined, 'wrong']) {
      const { next, status, json } = run(SECRET, '/api/v1/products', header);
      expect(next).not.toHaveBeenCalled();
      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, error: 'Forbidden' }));
    }
  });
});

describe('parseAllowedOrigins', () => {
  it('splits and trims a comma-separated list', () => {
    expect(parseAllowedOrigins(' https://a.example , https://b.example,')).toEqual(['https://a.example', 'https://b.example']);
  });

  it('falls back to the local dev server', () => {
    expect(parseAllowedOrigins(undefined)).toEqual(['http://localhost:5173']);
    expect(parseAllowedOrigins('')).toEqual(['http://localhost:5173']);
  });
});

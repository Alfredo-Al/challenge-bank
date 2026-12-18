import { jest } from '@jest/globals';
import { ArgumentsHost, BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

function catchWith(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }), getRequest: () => ({ url: '/api/v1/things' }) }),
  } as unknown as ArgumentsHost;
  new HttpExceptionFilter().catch(exception, host);
  return { status, body: json.mock.calls[0][0] };
}

describe('HttpExceptionFilter', () => {
  it('answers with the status and message of an HTTP exception', () => {
    const { status, body } = catchWith(new NotFoundException('Sale not found'));
    expect(status).toHaveBeenCalledWith(404);
    expect(body).toEqual({ statusCode: 404, message: 'Sale not found', path: '/api/v1/things', timestamp: expect.any(String) });
  });

  it('keeps the list of validation messages', () => {
    const { body } = catchWith(new BadRequestException(['email must be an email']));
    expect(body).toMatchObject({ statusCode: 400, message: ['email must be an email'] });
  });

  it('uses the payload itself when an HTTP exception carries a plain string', () => {
    const { body } = catchWith(new HttpException('Gone for good', 410));
    expect(body).toMatchObject({ statusCode: 410, message: 'Gone for good' });
  });

  it('hides the details of unexpected errors behind a generic 500', () => {
    const { status, body } = catchWith(new Error('connection string with password'));
    expect(status).toHaveBeenCalledWith(500);
    expect(body).toMatchObject({ statusCode: 500, message: 'Internal server error' });
    expect(JSON.stringify(body)).not.toContain('password');
  });
});

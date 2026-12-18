import { err, ok } from './result.js';

describe('Result', () => {
  it('ok wraps a success value', () => expect(ok(5)).toEqual({ ok: true, value: 5 }));
  it('err wraps a failure', () => expect(err('BOOM')).toEqual({ ok: false, error: 'BOOM' }));
});

import { describe, expect, it } from 'vitest';
import { cardBrand, passesLuhn } from './CheckoutPage';

describe('checkout card validation', () => {
  it('accepts a valid Visa number', () => expect(passesLuhn('4111 1111 1111 1111')).toBe(true));
  it('accepts a valid Mastercard number', () => expect(passesLuhn('5555 5555 5555 4444')).toBe(true));
  it('rejects an invalid card number', () => expect(passesLuhn('4111 1111 1111 1112')).toBe(false));
  it('detects supported brands', () => { expect(cardBrand('4111111111111111')).toBe('Visa'); expect(cardBrand('5555555555554444')).toBe('Mastercard'); });
  it('returns no brand for unsupported prefixes', () => expect(cardBrand('6011111111111117')).toBe(''));
});

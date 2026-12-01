import { describe, expect, it } from "vitest";
import {
  cardBrand,
  formatCardNumber,
  formatExpiry,
  isValidExpiry,
  passesLuhn,
} from "./CheckoutPage";

describe("checkout card validation", () => {
  it("accepts a valid Visa number", () =>
    expect(passesLuhn("4111 1111 1111 1111")).toBe(true));
  it("accepts a valid Mastercard number", () =>
    expect(passesLuhn("5555 5555 5555 4444")).toBe(true));
  it("rejects an invalid card number", () =>
    expect(passesLuhn("4111 1111 1111 1112")).toBe(false));
  it("detects supported brands", () => {
    expect(cardBrand("4111111111111111")).toBe("Visa");
    expect(cardBrand("5555555555554444")).toBe("Mastercard");
  });
  it("returns no brand for unsupported prefixes", () =>
    expect(cardBrand("6011111111111117")).toBe(""));
  it("formats card numbers in groups of four", () =>
    expect(formatCardNumber("4111111111111111")).toBe("4111 1111 1111 1111"));
  it("formats expiry after four digits", () =>
    expect(formatExpiry("0828")).toBe("08/28"));
  it("keeps only four expiry digits", () =>
    expect(formatExpiry("08/289")).toBe("08/28"));
  it("rejects an invalid expiry month", () =>
    expect(isValidExpiry("50/28")).toBe(false));
  it("rejects an expired card", () =>
    expect(isValidExpiry("12/25", new Date("2026-12-01T12:00:00Z"))).toBe(
      false,
    ));
  it("accepts the current expiry month and future dates", () => {
    expect(isValidExpiry("12/26", new Date("2026-12-01T12:00:00Z"))).toBe(true);
    expect(isValidExpiry("01/27", new Date("2026-12-01T12:00:00Z"))).toBe(true);
  });
});

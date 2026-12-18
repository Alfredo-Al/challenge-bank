import type { CardBrand } from "../types";

export function passesLuhn(value: string) {
  const digits = value.replace(/\D/g, "");
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (alternate) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    alternate = !alternate;
  }
  return digits.length >= 12 && sum % 10 === 0;
}

export function cardBrand(value: string): CardBrand {
  const digits = value.replace(/\D/g, "");
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  return "";
}

export function formatCardNumber(value: string) {
  return value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function isValidExpiry(value: string, now = new Date()) {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value);
  if (!match) return false;
  const expiryMonth = Number(match[1]);
  const expiryYear = 2000 + Number(match[2]);
  return expiryYear > now.getFullYear() || (expiryYear === now.getFullYear() && expiryMonth >= now.getMonth() + 1);
}

export const CARD_ERRORS = {
  number: "El número de tarjeta no es válido.",
  expiry: "La fecha de vencimiento no es válida.",
  cvc: "El CVV no es válido.",
} as const;

/** First problem with the card, or null when it can be sent to the provider. VISA and Mastercard use a 3-digit CVC. */
export function cardError(card: { number: string; expiry: string; cvc: string }, now = new Date()): string | null {
  if (!passesLuhn(card.number)) return CARD_ERRORS.number;
  if (!isValidExpiry(card.expiry, now)) return CARD_ERRORS.expiry;
  const cvcPattern = cardBrand(card.number) ? /^\d{3}$/ : /^\d{3,4}$/;
  if (!cvcPattern.test(card.cvc)) return CARD_ERRORS.cvc;
  return null;
}

import { initialCheckoutState, type CheckoutState } from "./checkoutSlice";

export const STORAGE_KEY = "checkout:v1";
const STEPS = new Set(["details", "summary", "result"]);

/** What survives a refresh. Payment tokens, in-flight flags and errors are deliberately left out. */
type PersistedCheckout = Pick<CheckoutState, "step" | "selection" | "idempotencyKey" | "details" | "sale" | "card" | "status">;

export function saveCheckout({ step, selection, idempotencyKey, details, sale, card, status }: CheckoutState): void {
  const persisted: PersistedCheckout = { step, selection, idempotencyKey, details, sale, card, status };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
}

export function loadCheckout(): CheckoutState {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<PersistedCheckout> | null;
    if (!stored || (stored.step !== null && !STEPS.has(String(stored.step)))) return initialCheckoutState;
    return { ...initialCheckoutState, ...stored, details: { ...initialCheckoutState.details, ...stored.details } };
  } catch {
    return initialCheckoutState;
  }
}

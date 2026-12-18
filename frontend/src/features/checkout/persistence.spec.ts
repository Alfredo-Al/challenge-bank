import { makePersistentStore } from "../../store";
import { atSummary, customer } from "../../test-utils";
import { checkoutStarted, initialCheckoutState } from "./checkoutSlice";
import { loadCheckout, saveCheckout, STORAGE_KEY } from "./persistence";

beforeEach(() => localStorage.clear());

const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Record<string, unknown>;

describe("checkout persistence", () => {
  it("saves the progress but never the payment tokens, flags or errors", () => {
    saveCheckout({ ...initialCheckoutState, ...atSummary, submitting: true, error: "boom" });

    expect(stored()).toEqual({ step: "summary", selection: atSummary.selection, idempotencyKey: "key-1", details: customer, sale: atSummary.sale, card: atSummary.card, status: "PENDING" });
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain("tok_test");
  });

  it("restores the saved progress, back without payment tokens", () => {
    saveCheckout({ ...initialCheckoutState, ...atSummary });
    expect(loadCheckout()).toEqual({ ...initialCheckoutState, ...atSummary, payment: null });
  });

  it.each([
    ["nothing was saved", null],
    ["the data is not JSON", "{oops"],
    ["the step is unknown", JSON.stringify({ step: "teleport" })],
  ])("starts fresh when %s", (_case, value) => {
    if (value !== null) localStorage.setItem(STORAGE_KEY, value);
    expect(loadCheckout()).toEqual(initialCheckoutState);
  });

  it("fills delivery fields missing from older saves", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ step: null, details: { city: "Cali" } }));
    expect(loadCheckout().details).toEqual({ ...initialCheckoutState.details, city: "Cali" });
  });

  it("makes the app store resume the saved checkout and keep saving it", () => {
    saveCheckout({ ...initialCheckoutState, ...atSummary });
    const store = makePersistentStore();
    expect(store.getState().checkout.step).toBe("summary");

    store.dispatch(checkoutStarted({ productId: "p2", quantity: 1 }));
    expect(stored()).toMatchObject({ step: "details", selection: { productId: "p2", quantity: 1 } });
  });
});

import { jest } from "@jest/globals";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { api } from "../../services/api";
import { makeStore } from "../../store";
import { atDetails, atSummary, customer, response, saleSummary } from "../../test-utils";
import reducer, { backToDetails, checkoutClosed, checkoutStarted, confirmPayment, detailsChanged, initialCheckoutState, MESSAGES, refreshStatus, submitDetails, type CheckoutState } from "./checkoutSlice";

const httpError = (status: number) =>
  new AxiosError("failed", String(status), undefined, undefined, { status, data: {}, statusText: "", headers: {}, config: { headers: new AxiosHeaders() } } as AxiosResponse);

const storeAt = (checkout: Partial<CheckoutState>) => makeStore({ checkout: { ...initialCheckoutState, ...checkout } });

afterEach(() => jest.restoreAllMocks());

describe("checkout steps", () => {
  it("starts a checkout for the selected quantity with a fresh idempotency key, keeping saved delivery details", () => {
    const state = reducer({ ...initialCheckoutState, details: customer, status: "APPROVED" }, checkoutStarted({ productId: "p1", quantity: 3 }));

    expect(state).toMatchObject({ step: "details", selection: { productId: "p1", quantity: 3 }, details: customer, status: null, sale: null });
    expect(state.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(reducer(state, checkoutStarted({ productId: "p1", quantity: 3 })).idempotencyKey).not.toBe(state.idempotencyKey);
  });

  it("saves delivery details field by field", () => {
    const state = reducer(initialCheckoutState, detailsChanged({ city: "Medellin" }));
    expect(state.details).toEqual({ ...initialCheckoutState.details, city: "Medellin" });
  });

  it("goes back to the form keeping the sale but dropping the single-use payment tokens", () => {
    const state = reducer({ ...initialCheckoutState, ...atSummary, error: "x" }, backToDetails());
    expect(state).toMatchObject({ step: "details", sale: saleSummary, idempotencyKey: "key-1", payment: null, error: null });
  });

  it("closes the checkout but remembers the delivery details for next time", () => {
    const state = reducer({ ...initialCheckoutState, ...atSummary }, checkoutClosed());
    expect(state).toEqual({ ...initialCheckoutState, details: customer });
  });
});

describe("submitDetails", () => {
  const card = { brand: "Visa" as const, last4: "4242" };

  it("creates the customer and the sale with the checkout's idempotency key", async () => {
    jest.spyOn(api, "get").mockResolvedValue(response({ acceptanceToken: "acc", personalDataAuthToken: "pda" }));
    const post = jest.spyOn(api, "post").mockImplementation((async (url: string) => response(url === "/customers" ? { id: "cust-1" } : saleSummary)) as typeof api.post);
    const store = storeAt({ ...atDetails, details: customer });

    await store.dispatch(submitDetails({ providerCardToken: "tok_test", card }));

    expect(post).toHaveBeenCalledWith("/customers", { name: "Ana Perez", email: "ana@example.com", phone: "3001234567" });
    expect(post).toHaveBeenCalledWith("/sales", expect.objectContaining({ customerId: "cust-1", quantity: 2, idempotencyKey: "key-1", city: "Bogota" }));
    expect(store.getState().checkout).toMatchObject({
      step: "summary",
      sale: saleSummary,
      status: "PENDING",
      card,
      payment: { providerCardToken: "tok_test", acceptanceToken: "acc", personalDataAuthToken: "pda" },
      submitting: false,
    });
  });

  it("explains that the stock ran out when the sale is refused with 409", async () => {
    jest.spyOn(api, "get").mockResolvedValue(response({ acceptanceToken: "acc", personalDataAuthToken: "pda" }));
    jest.spyOn(api, "post").mockRejectedValue(httpError(409));
    const store = storeAt(atDetails);

    await store.dispatch(submitDetails({ providerCardToken: "tok_test", card }));

    expect(store.getState().checkout).toMatchObject({ step: "details", error: MESSAGES.outOfStock, submitting: false });
  });

  it("shows a generic error for any other failure", async () => {
    jest.spyOn(api, "get").mockRejectedValue(new Error("network"));
    const store = storeAt(atDetails);
    await store.dispatch(submitDetails({ providerCardToken: "tok_test", card }));
    expect(store.getState().checkout.error).toBe(MESSAGES.createFailed);
  });

  it("refuses to run without a product selection", async () => {
    const store = storeAt({ step: "details" });
    await store.dispatch(submitDetails({ providerCardToken: "tok_test", card }));
    expect(store.getState().checkout.error).toBe(MESSAGES.createFailed);
  });
});

describe("confirmPayment", () => {
  it("pays with the stored tokens and shows the result", async () => {
    const post = jest.spyOn(api, "post").mockResolvedValue(response({ saleStatus: "APPROVED" }));
    const store = storeAt(atSummary);

    await store.dispatch(confirmPayment());

    expect(post).toHaveBeenCalledWith("/payments/process", { saleId: saleSummary.saleId, providerCardToken: "tok_test", acceptanceToken: "acc", personalDataAuthToken: "pda" });
    expect(store.getState().checkout).toMatchObject({ step: "result", status: "APPROVED", payment: null });
  });

  it("shows the sale as expired when the reservation ran out (409)", async () => {
    jest.spyOn(api, "post").mockRejectedValue(httpError(409));
    const store = storeAt(atSummary);
    await store.dispatch(confirmPayment());
    expect(store.getState().checkout).toMatchObject({ step: "result", status: "EXPIRED" });
  });

  it.each([
    [502, MESSAGES.gatewayDown],
    [500, MESSAGES.paymentFailed],
  ])("stays on the summary with a retryable error on %i", async (status, message) => {
    jest.spyOn(api, "post").mockRejectedValue(httpError(status));
    const store = storeAt(atSummary);
    await store.dispatch(confirmPayment());
    expect(store.getState().checkout).toMatchObject({ step: "summary", error: message, submitting: false });
  });

  it("refuses to pay without card tokens", async () => {
    const store = storeAt({ ...atSummary, payment: null });
    await store.dispatch(confirmPayment());
    expect(store.getState().checkout.error).toBe(MESSAGES.paymentFailed);
  });
});

describe("refreshStatus", () => {
  it("moves a sale that is no longer payable from the summary to its result", async () => {
    jest.spyOn(api, "get").mockResolvedValue(response({ status: "EXPIRED" }));
    const store = storeAt(atSummary);
    await store.dispatch(refreshStatus());
    expect(store.getState().checkout).toMatchObject({ step: "result", status: "EXPIRED" });
  });

  it("keeps the summary while the sale is still pending", async () => {
    jest.spyOn(api, "get").mockResolvedValue(response({ status: "PENDING" }));
    const store = storeAt(atSummary);
    await store.dispatch(refreshStatus());
    expect(store.getState().checkout.step).toBe("summary");
  });

  it("does nothing without a sale or when the status cannot be read", async () => {
    const get = jest.spyOn(api, "get").mockRejectedValue(new Error("network"));
    const noSale = storeAt({});
    await noSale.dispatch(refreshStatus());
    expect(get).not.toHaveBeenCalled();

    const store = storeAt(atSummary);
    await store.dispatch(refreshStatus());
    expect(store.getState().checkout.status).toBe("PENDING");
  });
});

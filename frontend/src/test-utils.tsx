import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AxiosResponse } from "axios";
import { Provider } from "react-redux";
import { App } from "./App";
import { initialCheckoutState, type CheckoutState } from "./features/checkout/checkoutSlice";
import { makeStore } from "./store";
import type { CustomerDetails, Product, SaleSummary } from "./types";

/** Mounts the whole app with a fresh store, optionally resuming the checkout at a given step. */
export function renderApp(checkout: Partial<CheckoutState> = {}) {
  const user = userEvent.setup();
  const store = makeStore({ checkout: { ...initialCheckoutState, ...checkout } });
  const view = render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
  return { user, store, ...view };
}

export const response = <T,>(data: T) => ({ data, status: 200 }) as AxiosResponse<T>;

export const bottle: Product = {
  id: "00000000-0000-4000-8000-000000000003",
  name: "Botella térmica",
  description: "Acero inoxidable, 750 ml",
  priceCop: 89900,
  stockAvailable: 10,
  isActive: true,
};

export const saleSummary: SaleSummary = {
  saleId: "00000000-0000-4000-8000-000000000001",
  status: "PENDING",
  productName: "Botella térmica",
  unitPriceCop: 89900,
  quantity: 2,
  subtotalCop: 179800,
  baseFeeCop: 5000,
  deliveryFeeCop: 10000,
  totalCop: 194800,
  reservationExpiresAt: "2026-12-18T15:15:00.000Z",
};

export const customer: CustomerDetails = { name: "Ana Perez", email: "ana@example.com", phone: "3001234567", address: "Calle 1 # 2-3", city: "Bogota" };

export const atDetails: Partial<CheckoutState> = { step: "details", selection: { productId: bottle.id, quantity: 2 }, idempotencyKey: "key-1" };

export const atSummary: Partial<CheckoutState> = {
  ...atDetails,
  step: "summary",
  details: customer,
  sale: saleSummary,
  status: "PENDING",
  card: { brand: "Visa", last4: "4242" },
  payment: { providerCardToken: "tok_test", acceptanceToken: "acc", personalDataAuthToken: "pda" },
};

export const atResult = (status: SaleSummary["status"]): Partial<CheckoutState> => ({ ...atSummary, step: "result", status, payment: null });

/** Matches money however the platform spaces the currency symbol (e.g. "$ 194.800"). */
export const money = (amount: string) => new RegExp(`\\$\\s?${amount.replace(".", "\\.")}`);

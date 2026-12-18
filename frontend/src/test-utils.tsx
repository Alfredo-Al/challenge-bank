import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AxiosResponse } from "axios";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { makeStore } from "./store";
import type { Product } from "./types";

/** Mounts the real routes and a fresh store at `path`, as if the user had navigated there. */
export function renderApp(path = "/", state?: unknown) {
  const user = userEvent.setup();
  const store = makeStore();
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <AppRoutes />
      </MemoryRouter>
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

export const saleSummary = {
  saleId: "00000000-0000-4000-8000-000000000001",
  status: "PENDING",
  productName: "Botella térmica",
  unitPriceCop: 89900,
  quantity: 2,
  subtotalCop: 179800,
  baseFeeCop: 5000,
  deliveryFeeCop: 10000,
  totalCop: 194800,
};

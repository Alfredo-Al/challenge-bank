import { jest } from "@jest/globals";
import { screen } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { MESSAGES } from "../features/checkout/checkoutSlice";
import { api } from "../services/api";
import { atSummary, bottle, money, renderApp, response, saleSummary } from "../test-utils";

let saleStatus = "PENDING";
let getSpy: jest.SpiedFunction<typeof api.get>;

beforeEach(() => {
  saleStatus = "PENDING";
  getSpy = jest.spyOn(api, "get").mockImplementation((async (url: string) => response(url === "/products" ? [bottle] : { status: saleStatus })) as typeof api.get);
});
afterEach(() => jest.restoreAllMocks());

describe("SummaryPage", () => {
  it("shows the product amount, the base fee, the delivery fee, the total and the masked card", () => {
    renderApp(atSummary);

    expect(screen.getByRole("dialog", { name: "Resumen de compra" })).toBeInTheDocument();
    expect(screen.getByText(money("179.800"))).toBeInTheDocument();
    expect(screen.getByText(money("5.000"))).toBeInTheDocument();
    expect(screen.getByText(money("10.000"))).toBeInTheDocument();
    expect(screen.getByText(money("194.800"))).toBeInTheDocument();
    expect(screen.getByText("Tarjeta Visa •••• 4242")).toBeInTheDocument();
    expect(screen.getByText(/Reservamos tus unidades hasta las/)).toBeInTheDocument();
  });

  it("pays and shows the final status", async () => {
    const post = jest.spyOn(api, "post").mockResolvedValue(response({ saleStatus: "APPROVED" }));
    const { user } = renderApp(atSummary);

    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));

    expect(await screen.findByRole("heading", { name: "Pago aprobado" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("shows that the payment is being processed until the service answers", async () => {
    let answer: (value: AxiosResponse) => void = () => undefined;
    jest.spyOn(api, "post").mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { user } = renderApp(atSummary);

    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));
    expect(screen.getByRole("button", { name: "Procesando…" })).toBeDisabled();

    answer(response({ saleStatus: "APPROVED" }));
    expect(await screen.findByRole("heading", { name: "Pago aprobado" })).toBeInTheDocument();
  });

  it("keeps the summary with a retryable error when the payment cannot be processed", async () => {
    jest.spyOn(api, "post").mockRejectedValue(new Error("network"));
    const { user } = renderApp(atSummary);

    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));

    expect(await screen.findByText(MESSAGES.paymentFailed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar compra" })).toBeEnabled();
  });

  it("after a refresh, asks for the card again because it is never stored", async () => {
    const { user, store } = renderApp({ ...atSummary, payment: null });

    expect(screen.queryByRole("button", { name: "Confirmar compra" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ingresar tarjeta" }));

    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();
    expect(store.getState().checkout.sale).toEqual(saleSummary);
  });

  it("lets the customer go back and edit the form", async () => {
    const { user } = renderApp(atSummary);
    await user.click(screen.getByRole("button", { name: "Editar datos" }));
    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();
  });

  it("checks the sale on open and shows the result if it expired meanwhile", async () => {
    saleStatus = "EXPIRED";
    renderApp(atSummary);

    expect(await screen.findByRole("heading", { name: "Reserva vencida" })).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith(`/sales/${saleSummary.saleId}/status`);
  });
});

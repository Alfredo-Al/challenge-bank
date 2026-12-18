import { jest } from "@jest/globals";
import { act, screen } from "@testing-library/react";
import { api } from "../services/api";
import { atResult, bottle, money, renderApp, response, saleSummary } from "../test-utils";
import { checkDelay, MAX_CHECKS } from "./ResultPage";

let statuses: string[];
let getSpy: jest.SpiedFunction<typeof api.get>;
const statusCalls = () => getSpy.mock.calls.filter(([url]) => url !== "/products").length;
const receipt = () => screen.getByRole("status").closest("[aria-busy]");

beforeEach(() => {
  statuses = [];
  getSpy = jest.spyOn(api, "get").mockImplementation((async (url: string) => {
    if (url === "/products") return response([bottle]);
    const status = statuses.shift();
    if (!status) throw new Error("network");
    return response({ status });
  }) as typeof api.get);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("ResultPage", () => {
  it("shows the approved receipt with the purchase details", () => {
    renderApp(atResult("APPROVED"));

    expect(screen.getByRole("heading", { name: "Pago aprobado" })).toBeInTheDocument();
    expect(screen.getByText(money("194.800"))).toBeInTheDocument();
    expect(screen.getByText("Visa •••• 4242")).toBeInTheDocument();
    expect(screen.getByText(saleSummary.saleId)).toBeInTheDocument();
    expect(statusCalls()).toBe(0);
  });

  it.each([
    ["DECLINED", "Pago rechazado"],
    ["CANCELLED", "Pago no completado"],
    ["EXPIRED", "Reserva vencida"],
  ] as const)("explains a %s sale", (status, title) => {
    renderApp(atResult(status));
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  });

  it("shows the receipt as processing while it keeps checking, until the provider decides", async () => {
    statuses = ["PENDING", "APPROVED"];
    renderApp(atResult("PENDING"));

    expect(screen.getByRole("heading", { name: "Procesando tu pago" })).toBeInTheDocument();
    expect(receipt()).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText(money("194.800"))).toBeInTheDocument();
    expect(screen.getByText(saleSummary.saleId)).toBeInTheDocument();

    expect(await screen.findByRole("heading", { name: "Pago aprobado" }, { timeout: 4000 })).toBeInTheDocument();
    expect(receipt()).toHaveAttribute("aria-busy", "false");
    expect(statusCalls()).toBe(2);
  });

  it("stops after a bounded number of checks and lets the customer ask again", async () => {
    jest.useFakeTimers();
    const { store } = renderApp(atResult("PENDING"));

    // One step per check: React applies each answer when act() returns, which schedules the next check.
    for (let check = 0; check <= MAX_CHECKS; check += 1) await act(() => jest.advanceTimersByTimeAsync(checkDelay(MAX_CHECKS)));
    expect(statusCalls()).toBe(MAX_CHECKS);
    expect(store.getState().checkout.status).toBe("PENDING");
    expect(screen.getByRole("heading", { name: "Pago pendiente" })).toBeInTheDocument();
    expect(receipt()).toHaveAttribute("aria-busy", "false");

    statuses = ["APPROVED"];
    act(() => screen.getByRole("button", { name: /Consultar de nuevo/ }).click());
    expect(screen.getByRole("heading", { name: "Procesando tu pago" })).toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByRole("heading", { name: "Pago aprobado" })).toBeInTheDocument();
  });

  it("goes back to the product page, which loads the refreshed stock", async () => {
    const { user, store } = renderApp(atResult("APPROVED"));
    await user.click(screen.getByRole("button", { name: "Volver al producto" }));

    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
    expect(store.getState().checkout.step).toBeNull();
  });
});

describe("checkDelay", () => {
  it("checks at once, then backs off exponentially up to 15 seconds", () => {
    expect([0, 1, 2, 3, 4, 10].map(checkDelay)).toEqual([0, 2000, 4000, 8000, 15000, 15000]);
  });
});

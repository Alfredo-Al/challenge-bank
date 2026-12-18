import { jest } from "@jest/globals";
import { act, screen } from "@testing-library/react";
import { api } from "../services/api";
import { bottle, renderApp, response, saleSummary } from "../test-utils";

let getSpy: jest.SpiedFunction<typeof api.get>;
const statusOf = (status: string) => response({ saleId: saleSummary.saleId, status });

beforeEach(() => {
  localStorage.clear();
  getSpy = jest.spyOn(api, "get").mockImplementation((async (url: string) => (url === "/products" ? response([bottle]) : statusOf("APPROVED"))) as typeof api.get);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("ResultPage", () => {
  it("shows the approved receipt with the purchase details", async () => {
    renderApp("/result", { sale: saleSummary });

    expect(await screen.findByText("Pago aprobado")).toBeInTheDocument();
    expect(screen.getByText("Tu compra fue procesada correctamente.")).toBeInTheDocument();
    expect(screen.getByText("194.800 COP")).toBeInTheDocument();
    expect(screen.getByText("Botella térmica")).toBeInTheDocument();
    expect(screen.getByText(saleSummary.saleId)).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith(`/sales/${saleSummary.saleId}/status`);
  });

  it("shows a declined payment", async () => {
    getSpy.mockResolvedValue(statusOf("DECLINED"));
    renderApp("/result", { sale: saleSummary });

    expect(await screen.findByText("Pago rechazado")).toBeInTheDocument();
    expect(screen.getByText("No fue posible completar el pago.")).toBeInTheDocument();
  });

  it("keeps checking while the payment is pending", async () => {
    jest.useFakeTimers();
    getSpy.mockResolvedValueOnce(statusOf("PENDING")).mockResolvedValue(statusOf("APPROVED"));
    renderApp("/result", { sale: saleSummary });

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Pago pendiente")).toBeInTheDocument();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByText("Pago aprobado")).toBeInTheDocument();
  });

  it("recovers the purchase status after a page refresh", async () => {
    localStorage.setItem("checkout-progress", JSON.stringify({ saleId: saleSummary.saleId }));
    renderApp("/result");

    expect(await screen.findByText("Pago aprobado")).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith(`/sales/${saleSummary.saleId}/status`);
  });

  it("does not query anything when there is no purchase to check", () => {
    renderApp("/result");
    expect(screen.getByText("Pago pendiente")).toBeInTheDocument();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it("keeps the last known status when the status request fails", async () => {
    getSpy.mockRejectedValue(new Error("network"));
    renderApp("/result", { sale: saleSummary });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("Pago pendiente")).toBeInTheDocument();
  });

  it("goes back to the product page with the refreshed stock", async () => {
    const { user } = renderApp("/result", { sale: saleSummary });
    await screen.findByText("Pago aprobado");

    await user.click(screen.getByRole("link", { name: "Volver al producto" }));
    expect(await screen.findByText("10 unidades disponibles")).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith("/products");
  });
});

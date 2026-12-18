import { jest } from "@jest/globals";
import { screen } from "@testing-library/react";
import { api } from "../services/api";
import { renderApp, response, saleSummary } from "../test-utils";

const summaryState = {
  sale: saleSummary,
  providerCardToken: "tok_test",
  acceptanceToken: "acc",
  personalDataAuthToken: "pda",
  customerEmail: "ana@example.com",
};

let postSpy: jest.SpiedFunction<typeof api.post>;

beforeEach(() => {
  localStorage.clear();
  postSpy = jest.spyOn(api, "post").mockResolvedValue(response({ saleStatus: "PENDING" }));
  jest.spyOn(api, "get").mockResolvedValue(response({ status: "APPROVED" }));
});
afterEach(() => jest.restoreAllMocks());

describe("SummaryPage", () => {
  it("shows the product amount, the base fee, the delivery fee and the total", () => {
    renderApp("/summary", summaryState);

    expect(screen.getByRole("dialog", { name: "Resumen de compra" })).toBeInTheDocument();
    for (const amount of ["89.900 COP", "179.800 COP", "5.000 COP", "10.000 COP", "194.800 COP"]) {
      expect(screen.getByText(amount)).toBeInTheDocument();
    }
  });

  it("remembers only the sale id so the result can be recovered after a refresh", () => {
    renderApp("/summary", summaryState);

    expect(JSON.parse(localStorage.getItem("checkout-progress") ?? "null")).toEqual({ saleId: saleSummary.saleId });
    expect(Object.keys(localStorage).map((key) => localStorage.getItem(key)).join("|")).not.toContain("tok_test");
  });

  it("pays with the card token and shows the final status", async () => {
    const { user } = renderApp("/summary", summaryState);
    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));

    expect(await screen.findByText("Pago aprobado")).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith("/payments/process", {
      saleId: saleSummary.saleId,
      providerCardToken: "tok_test",
      acceptanceToken: "acc",
      personalDataAuthToken: "pda",
      customerEmail: "ana@example.com",
    });
  });

  it("shows an error and lets the user retry when the payment cannot be processed", async () => {
    postSpy.mockRejectedValue(new Error("502"));
    const { user } = renderApp("/summary", summaryState);
    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));

    expect(await screen.findByText("No pudimos procesar la transacción.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar compra" })).toBeEnabled();
  });

  it("explains that there is nothing to pay when there is no active purchase", () => {
    renderApp("/summary");
    expect(screen.getByText("No hay una compra activa.")).toBeInTheDocument();
  });
});

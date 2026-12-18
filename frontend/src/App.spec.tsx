import { jest } from "@jest/globals";
import { screen } from "@testing-library/react";
import { api } from "./services/api";
import { atResult, bottle, renderApp, response } from "./test-utils";

beforeEach(() => jest.spyOn(api, "get").mockImplementation((async (url: string) => response(url === "/products" ? [bottle] : { status: "APPROVED" })) as typeof api.get));
afterEach(() => jest.restoreAllMocks());

describe("App", () => {
  it("shows the product page when no checkout is in progress", async () => {
    renderApp();
    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Daily Goods" })).toHaveAttribute("href", "/");
  });

  it("shows only the final status once the checkout has a result", async () => {
    renderApp(atResult("APPROVED"));
    expect(await screen.findByRole("heading", { name: "Pago aprobado" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Botella térmica" })).not.toBeInTheDocument();
  });
});

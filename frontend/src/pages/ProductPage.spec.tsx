import { jest } from "@jest/globals";
import { screen } from "@testing-library/react";
import { api } from "../services/api";
import { bottle, renderApp, response } from "../test-utils";

let getSpy: jest.SpiedFunction<typeof api.get>;

beforeEach(() => {
  localStorage.clear();
  getSpy = jest.spyOn(api, "get").mockResolvedValue(response([bottle]));
});
afterEach(() => jest.restoreAllMocks());

describe("ProductPage", () => {
  it("shows the product with its price and available stock", async () => {
    renderApp("/");

    expect(screen.getByText("Cargando producto…")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
    expect(screen.getByText("Acero inoxidable, 750 ml")).toBeInTheDocument();
    expect(screen.getByText(/89\.900/)).toBeInTheDocument();
    expect(screen.getByText("10 unidades disponibles")).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith("/products");
  });

  it("keeps the quantity between 1 and the available stock", async () => {
    getSpy.mockResolvedValue(response([{ ...bottle, stockAvailable: 2 }]));
    const { user } = renderApp("/");
    const quantity = await screen.findByRole("status");

    await user.click(screen.getByRole("button", { name: "Disminuir cantidad" }));
    expect(quantity).toHaveTextContent("1");
    for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole("button", { name: "Aumentar cantidad" }));
    expect(quantity).toHaveTextContent("2");
  });

  it("browses the product gallery with the arrows and the dots", async () => {
    const { user } = renderApp("/");
    expect(await screen.findByAltText("Botella térmica, vista 1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Siguiente imagen" }));
    expect(screen.getByAltText("Botella térmica, vista 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Imagen anterior" }));
    await user.click(screen.getByRole("button", { name: "Imagen anterior" }));
    expect(screen.getByAltText("Botella térmica, vista 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver imagen 1" }));
    expect(screen.getByAltText("Botella térmica, vista 1")).toBeInTheDocument();
  });

  it("opens the card and delivery form and remembers the selection for a page refresh", async () => {
    const { user } = renderApp("/");
    await user.click(await screen.findByRole("button", { name: "Aumentar cantidad" }));
    await user.click(screen.getByRole("button", { name: "Pay with credit card" }));

    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("checkout-selection") ?? "null")).toEqual({ productId: bottle.id, quantity: 2 });
  });

  it("tells the user when the product cannot be loaded", async () => {
    getSpy.mockRejectedValue(new Error("network"));
    renderApp("/");
    expect(await screen.findByText("No pudimos cargar el producto.")).toBeInTheDocument();
  });

  it("tells the user when there are no products", async () => {
    getSpy.mockResolvedValue(response([]));
    renderApp("/");
    expect(await screen.findByText("No hay productos disponibles.")).toBeInTheDocument();
  });
});

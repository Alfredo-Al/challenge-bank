import { describe, expect, it } from "vitest";
import reducer, { fetchProducts } from "./productsSlice";

describe("products slice", () => {
  it("starts idle with no products", () => {
    expect(reducer(undefined, { type: "unknown" })).toEqual({
      items: [],
      loading: false,
      error: "",
    });
  });

  it("stores products after a successful request", () => {
    const product = {
      id: "1",
      name: "Demo",
      description: "Demo",
      priceCop: 100,
      stockAvailable: 4,
      isActive: true,
    };
    const state = reducer(
      { items: [], loading: true, error: "" },
      fetchProducts.fulfilled([product], "request"),
    );
    expect(state).toEqual({ items: [product], loading: false, error: "" });
  });

  it("stores a user-safe error after a failed request", () => {
    const state = reducer(
      { items: [], loading: true, error: "" },
      fetchProducts.rejected(new Error("network"), "request"),
    );
    expect(state).toEqual({
      items: [],
      loading: false,
      error: "No pudimos cargar el producto.",
    });
  });
});

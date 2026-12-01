import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api } from "../../services/api";
import type { Product } from "../../types";

export const fetchProducts = createAsyncThunk(
  "products/fetch",
  async () => (await api.get<Product[]>("/products")).data,
);

const slice = createSlice({
  name: "products",
  initialState: { items: [] as Product[], loading: false, error: "" },
  reducers: {},
  extraReducers: (builder) =>
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.loading = true;
        state.error = "";
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchProducts.rejected, (state) => {
        state.loading = false;
        state.error = "No pudimos cargar el producto.";
      }),
});

export default slice.reducer;

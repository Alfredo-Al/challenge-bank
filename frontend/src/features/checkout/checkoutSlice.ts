import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { isAxiosError } from "axios";
import { api } from "../../services/api";
import type { CardBrand, CustomerDetails, SaleStatus, SaleSummary } from "../../types";

/** The checkout is a state machine: no step means the customer is on the product page. */
export type CheckoutStep = "details" | "summary" | "result";

export interface Selection {
  productId: string;
  quantity: number;
}

/** Safe to show and to keep: never the full number or the CVC. */
export interface CardDisplay {
  brand: CardBrand;
  last4: string;
}

/** Single-use provider tokens. Kept in memory only, never persisted. */
export interface PaymentTokens {
  providerCardToken: string;
  acceptanceToken: string;
  personalDataAuthToken: string;
}

export interface CheckoutState {
  step: CheckoutStep | null;
  selection: Selection | null;
  /** One per checkout attempt, so resubmitting the form reuses the same sale and reservation. */
  idempotencyKey: string | null;
  details: CustomerDetails;
  sale: SaleSummary | null;
  card: CardDisplay | null;
  status: SaleStatus | null;
  payment: PaymentTokens | null;
  submitting: boolean;
  error: string | null;
}

const emptyDetails: CustomerDetails = { name: "", email: "", phone: "", address: "", city: "" };

export const initialCheckoutState: CheckoutState = {
  step: null,
  selection: null,
  idempotencyKey: null,
  details: emptyDetails,
  sale: null,
  card: null,
  status: null,
  payment: null,
  submitting: false,
  error: null,
};

export const MESSAGES = {
  outOfStock: "Ya no hay unidades suficientes. Ajusta la cantidad e intenta de nuevo.",
  createFailed: "No pudimos crear la compra. Intenta nuevamente.",
  gatewayDown: "El proveedor de pagos no respondió. Intenta nuevamente en unos segundos.",
  paymentFailed: "No pudimos procesar la transacción.",
} as const;

const statusOf = (error: unknown) => (isAxiosError(error) ? error.response?.status : undefined);

interface ThunkConfig {
  state: { checkout: CheckoutState };
  rejectValue: string;
}

/**
 * Creates (or, for a repeated attempt, reuses) the customer and the PENDING sale for an already tokenized card.
 * The card is tokenized by the form beforehand, so its number never travels through a Redux action.
 */
export const submitDetails = createAsyncThunk<
  { sale: SaleSummary; payment: PaymentTokens; card: CardDisplay },
  { providerCardToken: string; card: CardDisplay },
  ThunkConfig
>("checkout/submitDetails", async ({ providerCardToken, card }, { getState, rejectWithValue }) => {
  const { selection, idempotencyKey, details } = getState().checkout;
  if (!selection || !idempotencyKey) return rejectWithValue(MESSAGES.createFailed);
  try {
    const acceptance = (await api.get<Omit<PaymentTokens, "providerCardToken">>("/payments/acceptance")).data;
    const customer = (await api.post<{ id: string }>("/customers", { name: details.name, email: details.email, phone: details.phone })).data;
    const sale = (
      await api.post<SaleSummary>("/sales", {
        customerId: customer.id,
        productId: selection.productId,
        quantity: selection.quantity,
        idempotencyKey,
        recipientName: details.name,
        recipientPhone: details.phone,
        address: details.address,
        city: details.city,
      })
    ).data;
    return { sale, card, payment: { providerCardToken, ...acceptance } };
  } catch (error) {
    return rejectWithValue(statusOf(error) === 409 ? MESSAGES.outOfStock : MESSAGES.createFailed);
  }
});

/** Charges the sale. A 409 means the reservation expired: the sale is shown as expired, nothing is charged. */
export const confirmPayment = createAsyncThunk<{ status: SaleStatus }, void, ThunkConfig>(
  "checkout/confirmPayment",
  async (_, { getState, rejectWithValue }) => {
    const { sale, payment } = getState().checkout;
    if (!sale || !payment) return rejectWithValue(MESSAGES.paymentFailed);
    try {
      const result = (await api.post<{ saleStatus: SaleStatus }>("/payments/process", { saleId: sale.saleId, ...payment })).data;
      return { status: result.saleStatus };
    } catch (error) {
      const status = statusOf(error);
      if (status === 409) return { status: "EXPIRED" };
      return rejectWithValue(status === 502 ? MESSAGES.gatewayDown : MESSAGES.paymentFailed);
    }
  },
);

/** Reads the authoritative sale status, e.g. while the provider is still deciding or after a page refresh. */
export const refreshStatus = createAsyncThunk<{ status: SaleStatus }, void, ThunkConfig>(
  "checkout/refreshStatus",
  async (_, { getState, rejectWithValue }) => {
    const saleId = getState().checkout.sale?.saleId;
    if (!saleId) return rejectWithValue("No sale");
    try {
      return { status: (await api.get<{ status: SaleStatus }>(`/sales/${saleId}/status`)).data.status };
    } catch {
      return rejectWithValue("Status unavailable");
    }
  },
);

const slice = createSlice({
  name: "checkout",
  initialState: initialCheckoutState,
  reducers: {
    checkoutStarted: {
      reducer: (state, action: PayloadAction<Selection & { idempotencyKey: string }>) => {
        const { idempotencyKey, ...selection } = action.payload;
        return { ...initialCheckoutState, details: state.details, step: "details", selection, idempotencyKey };
      },
      prepare: (selection: Selection) => ({ payload: { ...selection, idempotencyKey: crypto.randomUUID() } }),
    },
    detailsChanged: (state, action: PayloadAction<Partial<CustomerDetails>>) => {
      state.details = { ...state.details, ...action.payload };
    },
    /** Back to the form, keeping the sale: resubmitting with the same key reuses it. */
    backToDetails: (state) => {
      state.step = "details";
      state.payment = null;
      state.error = null;
    },
    /** Leaves the flow; the delivery details stay as a convenience for the next purchase. */
    checkoutClosed: (state) => ({ ...initialCheckoutState, details: state.details }),
  },
  extraReducers: (builder) =>
    builder
      .addCase(submitDetails.pending, (state) => {
        state.submitting = true;
        state.error = null;
      })
      .addCase(submitDetails.fulfilled, (state, { payload }) => {
        state.submitting = false;
        state.step = "summary";
        state.sale = payload.sale;
        state.status = payload.sale.status;
        state.card = payload.card;
        state.payment = payload.payment;
      })
      .addCase(submitDetails.rejected, (state, { payload }) => {
        state.submitting = false;
        state.error = payload ?? MESSAGES.createFailed;
      })
      .addCase(confirmPayment.pending, (state) => {
        state.submitting = true;
        state.error = null;
      })
      .addCase(confirmPayment.fulfilled, (state, { payload }) => {
        state.submitting = false;
        state.step = "result";
        state.status = payload.status;
        state.payment = null;
      })
      .addCase(confirmPayment.rejected, (state, { payload }) => {
        state.submitting = false;
        state.error = payload ?? MESSAGES.paymentFailed;
      })
      .addCase(refreshStatus.fulfilled, (state, { payload }) => {
        state.status = payload.status;
        // A sale that stopped being payable (e.g. expired while the tab was closed) jumps to its result.
        if (state.step === "summary" && payload.status !== "PENDING") state.step = "result";
      }),
});

export const { checkoutStarted, detailsChanged, backToDetails, checkoutClosed } = slice.actions;
export default slice.reducer;

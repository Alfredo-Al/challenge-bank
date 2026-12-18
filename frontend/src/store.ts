import { combineReducers, configureStore } from "@reduxjs/toolkit";
import checkoutReducer from "./features/checkout/checkoutSlice";
import { loadCheckout, saveCheckout } from "./features/checkout/persistence";
import productsReducer from "./features/products/productsSlice";

const rootReducer = combineReducers({ products: productsReducer, checkout: checkoutReducer });
export type RootState = ReturnType<typeof rootReducer>;

export const makeStore = (preloadedState?: Partial<RootState>) => configureStore({ reducer: rootReducer, preloadedState });
export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];

/** The app store resumes the checkout saved in this browser and keeps saving its progress. */
export function makePersistentStore(): AppStore {
  const store = makeStore({ checkout: loadCheckout() });
  store.subscribe(() => saveCheckout(store.getState().checkout));
  return store;
}

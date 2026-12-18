import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { App } from "./App";
import { makePersistentStore } from "./store";
import "./styles.css";
import "./quantity.css";
import "./storefront.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <Provider store={makePersistentStore()}>
      <App />
    </Provider>
  </StrictMode>,
);

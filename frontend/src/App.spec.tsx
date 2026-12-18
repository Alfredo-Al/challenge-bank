import { jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { App } from "./App";
import { api } from "./services/api";
import { makeStore } from "./store";
import { bottle, response } from "./test-utils";

afterEach(() => jest.restoreAllMocks());

it("serves the product page at the root URL", async () => {
  jest.spyOn(api, "get").mockResolvedValue(response([bottle]));
  render(
    <Provider store={makeStore()}>
      <App />
    </Provider>,
  );
  expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Daily Goods" })).toHaveAttribute("href", "/");
});

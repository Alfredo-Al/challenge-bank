import { jest } from "@jest/globals";
import { fireEvent, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { CardInput } from "../services/payment-provider";

// The card goes straight to the provider; replace only that network boundary.
const tokenizeCard = jest.fn<(input: CardInput) => Promise<string>>();
jest.unstable_mockModule("../services/payment-provider", () => ({ tokenizeCard }));
const { api } = await import("../services/api");
const { bottle, renderApp, response, saleSummary } = await import("../test-utils");

const selection = { productId: bottle.id, quantity: 2 };
const acceptance = { acceptanceToken: "acc", personalDataAuthToken: "pda" };

let postSpy: jest.SpiedFunction<typeof api.post>;

beforeEach(() => {
  localStorage.clear();
  tokenizeCard.mockReset().mockResolvedValue("tok_test");
  jest.spyOn(api, "get").mockImplementation((async (url: string) => response(url === "/products" ? [bottle] : acceptance)) as typeof api.get);
  postSpy = jest.spyOn(api, "post").mockImplementation((async (url: string) => response(url === "/customers" ? { id: "cust-1" } : saleSummary)) as typeof api.post);
});
afterEach(() => jest.restoreAllMocks());

async function fillForm(user: UserEvent, card: Partial<{ number: string; expiry: string; cvv: string }> = {}) {
  await user.type(screen.getByLabelText("Nombre"), "Ana Perez");
  await user.type(screen.getByLabelText("Email"), "ana@example.com");
  await user.type(screen.getByLabelText("Teléfono"), "3001234567");
  await user.type(screen.getByLabelText("Dirección"), "Calle 1 # 2-3");
  await user.type(screen.getByLabelText("Ciudad"), "Bogota");
  await user.type(screen.getByLabelText(/Número de tarjeta/), card.number ?? "4242424242424242");
  await user.type(screen.getByLabelText("Vencimiento"), card.expiry ?? "1230");
  await user.type(screen.getByLabelText("CVV"), card.cvv ?? "123");
  await user.click(screen.getByRole("checkbox", { name: /Acepto los/ }));
  await user.click(screen.getByRole("checkbox", { name: /Autorizo el/ }));
}

const submitForm = () => fireEvent.submit(screen.getByRole("button", { name: "Revisar compra" }));

describe("CheckoutPage", () => {
  it("creates the customer and the pending sale, then shows the summary", async () => {
    const { user } = renderApp("/checkout", selection);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));

    expect(await screen.findByRole("dialog", { name: "Resumen de compra" })).toBeInTheDocument();
    expect(screen.getByText("194.800 COP")).toBeInTheDocument();
    expect(tokenizeCard).toHaveBeenCalledWith({ number: "4242424242424242", expMonth: "12", expYear: "30", cvc: "123", cardHolder: "Ana Perez" });
    expect(postSpy).toHaveBeenCalledWith("/customers", { name: "Ana Perez", email: "ana@example.com", phone: "3001234567" });
    expect(postSpy).toHaveBeenCalledWith("/sales", expect.objectContaining({ customerId: "cust-1", productId: bottle.id, quantity: 2, address: "Calle 1 # 2-3", city: "Bogota", idempotencyKey: expect.any(String) }));
  });

  it("never stores the card number or the CVV in the browser", async () => {
    const { user } = renderApp("/checkout", selection);
    await fillForm(user, { cvv: "987" });
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));
    await screen.findByRole("dialog", { name: "Resumen de compra" });

    const stored = Object.keys(localStorage).map((key) => localStorage.getItem(key)).join("|");
    expect(stored).not.toContain("4242");
    expect(stored).not.toContain("987");
  });

  it("formats the card number and expiry as the user types and shows the card brand", async () => {
    const { user } = renderApp("/checkout", selection);
    const cardNumber = screen.getByLabelText(/Número de tarjeta/);

    await user.type(cardNumber, "4242424242424242");
    expect(cardNumber).toHaveValue("4242 4242 4242 4242");
    expect(screen.getByRole("img", { name: "Visa" })).toBeInTheDocument();

    await user.clear(cardNumber);
    await user.type(cardNumber, "5555");
    expect(screen.getByRole("img", { name: "Mastercard" })).toBeInTheDocument();

    await user.clear(cardNumber);
    expect(screen.queryByRole("img", { name: /Visa|Mastercard/ })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Vencimiento"), "1230");
    expect(screen.getByLabelText("Vencimiento")).toHaveValue("12/30");
  });

  it.each([
    ["an invalid card number", { number: "4242424242424241" }, "El número de tarjeta no es válido."],
    ["an expired card", { expiry: "0120" }, "La fecha de vencimiento no es válida."],
    ["a short CVV", { cvv: "12" }, "El CVV no es válido."],
  ])("rejects %s without calling the provider", async (_case, card, message) => {
    const { user } = renderApp("/checkout", selection);
    await fillForm(user, card);
    submitForm();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(tokenizeCard).not.toHaveBeenCalled();
  });

  it("requires accepting the terms and the personal data policy", async () => {
    const { user } = renderApp("/checkout", selection);
    await fillForm(user);
    await user.click(screen.getByRole("checkbox", { name: /Autorizo el/ }));
    submitForm();

    expect(await screen.findByText("Debes aceptar los términos y el tratamiento de datos.")).toBeInTheDocument();
    expect(tokenizeCard).not.toHaveBeenCalled();
  });

  it("shows an error and lets the user retry when the purchase cannot be created", async () => {
    tokenizeCard.mockRejectedValue(new Error("provider down"));
    const { user } = renderApp("/checkout", selection);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));

    expect(await screen.findByText("No pudimos crear la compra. Intenta nuevamente.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revisar compra" })).toBeEnabled();
  });

  it("restores the product selection after a page refresh", async () => {
    localStorage.setItem("checkout-selection", JSON.stringify(selection));
    renderApp("/checkout");
    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();
  });

  it("sends the user back to the product when there is no selection", async () => {
    const { user } = renderApp("/checkout");
    expect(screen.getByText(/Tu selección expiró/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Volver al producto" }));
    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
  });

  it("shows the terms and the personal data policy in a dialog", async () => {
    const { user } = renderApp("/checkout", selection);

    await user.click(screen.getByRole("button", { name: "términos y condiciones" }));
    const terms = screen.getByRole("dialog", { name: "Términos y condiciones" });
    await user.click(within(terms).getByText("Cerrar"));
    expect(screen.queryByRole("dialog", { name: "Términos y condiciones" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "tratamiento de mis datos personales" }));
    const privacy = screen.getByRole("dialog", { name: "Tratamiento de datos personales" });
    await user.click(within(privacy).getAllByRole("button", { name: "Cerrar" })[0]);
    expect(screen.queryByRole("dialog", { name: "Tratamiento de datos personales" })).not.toBeInTheDocument();
  });

  it("closes the policy dialog when clicking outside it, keeping the form", async () => {
    const { user } = renderApp("/checkout", selection);
    await user.click(screen.getByRole("button", { name: "términos y condiciones" }));
    const backdrop = screen.getByRole("dialog", { name: "Términos y condiciones" }).parentElement;

    if (backdrop) await user.click(backdrop);
    expect(screen.queryByRole("dialog", { name: "Términos y condiciones" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();
  });

  it("closes the form when clicking outside it", async () => {
    const { user } = renderApp("/checkout", selection);
    const backdrop = screen.getByRole("dialog", { name: "Datos de compra" }).parentElement;

    if (backdrop) await user.click(backdrop);
    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
  });

  it("closes the form and returns to the product", async () => {
    const { user } = renderApp("/checkout", selection);
    const form = screen.getByRole("dialog", { name: "Datos de compra" });

    await user.click(within(form).getAllByRole("button", { name: "Cerrar" })[0]);
    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
  });
});

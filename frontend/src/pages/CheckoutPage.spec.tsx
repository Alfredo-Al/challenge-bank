import { jest } from "@jest/globals";
import { fireEvent, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { CardInput } from "../services/payment-provider";

// The card goes straight to the provider; replace only that network boundary.
const tokenizeCard = jest.fn<(input: CardInput) => Promise<string>>();
jest.unstable_mockModule("../services/payment-provider", () => ({ tokenizeCard }));
const { api } = await import("../services/api");
const { atDetails, bottle, customer, renderApp, response, saleSummary } = await import("../test-utils");
const { MESSAGES } = await import("../features/checkout/checkoutSlice");
const { saveCheckout, STORAGE_KEY } = await import("../features/checkout/persistence");

const acceptance = { acceptanceToken: "acc", personalDataAuthToken: "pda" };

let postSpy: jest.SpiedFunction<typeof api.post>;

beforeEach(() => {
  localStorage.clear();
  tokenizeCard.mockReset().mockResolvedValue("tok_test");
  jest.spyOn(api, "get").mockImplementation((async (url: string) => response(url === "/products" ? [bottle] : url === "/payments/acceptance" ? acceptance : { status: "PENDING" })) as typeof api.get);
  postSpy = jest.spyOn(api, "post").mockImplementation((async (url: string) => response(url === "/customers" ? { id: "cust-1" } : saleSummary)) as typeof api.post);
});
afterEach(() => jest.restoreAllMocks());

async function fillDetails(user: UserEvent) {
  await user.type(screen.getByLabelText("Nombre"), customer.name);
  await user.type(screen.getByLabelText("Email"), customer.email);
  await user.type(screen.getByLabelText("Teléfono"), customer.phone);
  await user.type(screen.getByLabelText("Dirección"), customer.address);
  await user.type(screen.getByLabelText("Ciudad"), customer.city);
}

async function fillForm(user: UserEvent, card: Partial<{ number: string; expiry: string; cvv: string }> = {}) {
  await fillDetails(user);
  await user.type(screen.getByLabelText(/Número de tarjeta/), card.number ?? "4242424242424242");
  await user.type(screen.getByLabelText("Vencimiento"), card.expiry ?? "1230");
  await user.type(screen.getByLabelText("CVV"), card.cvv ?? "123");
  await user.click(screen.getByRole("checkbox", { name: /Acepto los/ }));
  await user.click(screen.getByRole("checkbox", { name: /Autorizo el/ }));
}

const submitForm = () => fireEvent.submit(screen.getByRole("button", { name: "Revisar compra" }));

describe("CheckoutPage", () => {
  it("tokenizes the card, creates the pending sale and shows the summary", async () => {
    const { user } = renderApp(atDetails);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));

    expect(await screen.findByRole("dialog", { name: "Resumen de compra" })).toBeInTheDocument();
    expect(screen.getByText("Tarjeta Visa •••• 4242")).toBeInTheDocument();
    expect(tokenizeCard).toHaveBeenCalledWith({ number: "4242424242424242", expMonth: "12", expYear: "30", cvc: "123", cardHolder: "Ana Perez" });
    expect(postSpy).toHaveBeenCalledWith("/sales", expect.objectContaining({ productId: bottle.id, quantity: 2, idempotencyKey: "key-1", city: "Bogota" }));
  });

  it("never lets the card number or the CVV reach the saved checkout", async () => {
    const { user, store } = renderApp(atDetails);
    await fillForm(user, { cvv: "987" });
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));
    await screen.findByRole("dialog", { name: "Resumen de compra" });

    saveCheckout(store.getState().checkout);
    const stored = localStorage.getItem(STORAGE_KEY) ?? "";
    expect(stored).toContain('"last4":"4242"');
    expect(stored).not.toContain("4242424242424242");
    expect(stored).not.toContain("987");
  });

  it("saves the delivery details as they are typed, so a refresh keeps them", async () => {
    const { user, store } = renderApp(atDetails);
    await fillDetails(user);
    expect(store.getState().checkout.details).toEqual(customer);
  });

  it("fills the form with the delivery details already saved, but never the card", () => {
    renderApp({ ...atDetails, details: customer });
    expect(screen.getByLabelText("Ciudad")).toHaveValue("Bogota");
    expect(screen.getByLabelText(/Número de tarjeta/)).toHaveValue("");
  });

  it("formats the card number and expiry as the user types and shows the card brand", async () => {
    const { user } = renderApp(atDetails);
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
    const { user } = renderApp(atDetails);
    await fillForm(user, card);
    submitForm();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(tokenizeCard).not.toHaveBeenCalled();
  });

  it("requires accepting the terms and the personal data policy", async () => {
    const { user } = renderApp(atDetails);
    await fillForm(user);
    await user.click(screen.getByRole("checkbox", { name: /Autorizo el/ }));
    submitForm();

    expect(await screen.findByText("Debes aceptar los términos y el tratamiento de datos.")).toBeInTheDocument();
    expect(tokenizeCard).not.toHaveBeenCalled();
  });

  it("explains when the provider rejects the card and lets the user retry", async () => {
    tokenizeCard.mockRejectedValue(new Error("provider down"));
    const { user } = renderApp(atDetails);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));

    expect(await screen.findByText(/No pudimos validar la tarjeta/)).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Revisar compra" })).toBeEnabled();
  });

  it("explains when the purchase cannot be created", async () => {
    postSpy.mockRejectedValue(new Error("network"));
    const { user } = renderApp(atDetails);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));

    expect(await screen.findByText(MESSAGES.createFailed)).toBeInTheDocument();
  });

  it("shows the terms and the personal data policy in a dialog", async () => {
    const { user } = renderApp(atDetails);

    await user.click(screen.getByRole("button", { name: "términos y condiciones" }));
    const terms = screen.getByRole("dialog", { name: "Términos y condiciones" });
    await user.click(within(terms).getByText("Cerrar"));
    expect(screen.queryByRole("dialog", { name: "Términos y condiciones" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "tratamiento de mis datos personales" }));
    const privacy = screen.getByRole("dialog", { name: "Tratamiento de datos personales" });
    await user.click(within(privacy).getAllByRole("button", { name: "Cerrar" })[0]);
    expect(screen.queryByRole("dialog", { name: "Tratamiento de datos personales" })).not.toBeInTheDocument();
  });

  it("closes the policy dialog first with Escape, then the form", async () => {
    const { user, store } = renderApp(atDetails);
    await user.click(screen.getByRole("button", { name: "términos y condiciones" }));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Términos y condiciones" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Datos de compra" })).not.toBeInTheDocument();
    expect(store.getState().checkout.step).toBeNull();
  });

  it("closes the policy dialog when clicking outside it, keeping the form", async () => {
    const { user } = renderApp(atDetails);
    await user.click(screen.getByRole("button", { name: "términos y condiciones" }));
    const backdrop = screen.getByRole("dialog", { name: "Términos y condiciones" }).parentElement;

    if (backdrop) await user.click(backdrop);
    expect(screen.queryByRole("dialog", { name: "Términos y condiciones" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Datos de compra" })).toBeInTheDocument();
  });

  it("closes the form when clicking outside it", async () => {
    const { user } = renderApp(atDetails);
    const backdrop = screen.getByRole("dialog", { name: "Datos de compra" }).parentElement;

    if (backdrop) await user.click(backdrop);
    expect(screen.queryByRole("dialog", { name: "Datos de compra" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Botella térmica" })).toBeInTheDocument();
  });

  it("closes the form with its close button", async () => {
    const { user } = renderApp(atDetails);
    const form = screen.getByRole("dialog", { name: "Datos de compra" });

    await user.click(within(form).getAllByRole("button", { name: "Cerrar" })[0]);
    expect(screen.queryByRole("dialog", { name: "Datos de compra" })).not.toBeInTheDocument();
  });
});

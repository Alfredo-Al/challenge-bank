import { jest } from "@jest/globals";
import { tokenizeCard } from "./payment-provider";

const config = { baseUrl: "https://sandbox.test/v1", publicKey: "pub_test" };
const card = { number: "4242424242424242", expMonth: "12", expYear: "30", cvc: "123", cardHolder: "Ana Perez" };
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;

let fetchMock: jest.Mock<typeof fetch>;

beforeEach(() => {
  fetchMock = jest.fn<typeof fetch>();
  globalThis.fetch = fetchMock;
});

describe("tokenizeCard", () => {
  it("sends the card to the provider with the public key and returns the token", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: "tok_test" } }));

    await expect(tokenizeCard(card, config)).resolves.toBe("tok_test");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://sandbox.test/v1/tokens/cards");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer pub_test" });
    expect(init?.body).toBe(JSON.stringify({ number: "4242424242424242", exp_month: "12", exp_year: "30", cvc: "123", card_holder: "Ana Perez" }));
  });

  it("fails when the provider rejects the card", async () => {
    fetchMock.mockResolvedValue(json({ error: { type: "INPUT_VALIDATION_ERROR" } }, 422));
    await expect(tokenizeCard(card, config)).rejects.toThrow("Payment provider could not tokenize the card");
  });

  it("fails before sending anything when the provider is not configured", async () => {
    await expect(tokenizeCard(card)).rejects.toThrow("not configured");
    await expect(tokenizeCard(card, { ...config, publicKey: "" })).rejects.toThrow("not configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

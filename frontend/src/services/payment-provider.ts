export interface CardInput {
  number: string;
  expMonth: string;
  expYear: string;
  cvc: string;
  cardHolder: string;
}

export interface ProviderConfig {
  baseUrl: string;
  publicKey: string;
}

const envConfig: ProviderConfig = {
  baseUrl: import.meta.env?.VITE_PAYMENT_API_BASE_URL ?? "",
  publicKey: import.meta.env?.VITE_PAYMENT_PUBLIC_KEY ?? "",
};

/** Sends the card straight to the provider with the public key; our backend only ever sees the token. */
export async function tokenizeCard(input: CardInput, { baseUrl, publicKey }: ProviderConfig = envConfig) {
  if (!baseUrl || !publicKey) throw new Error("Payment provider Sandbox URL or public key is not configured");
  const response = await fetch(`${baseUrl}/tokens/cards`, {
    method: "POST",
    headers: { Authorization: `Bearer ${publicKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ number: input.number, exp_month: input.expMonth, exp_year: input.expYear, cvc: input.cvc, card_holder: input.cardHolder }),
  });
  const body = (await response.json()) as { data?: { id?: string } };
  if (!response.ok || !body.data?.id) throw new Error("Payment provider could not tokenize the card");
  return body.data.id;
}

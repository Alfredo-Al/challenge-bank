const baseUrl = import.meta.env?.VITE_PAYMENT_API_BASE_URL ?? "https://api-sandbox.co.uat.wompi.dev/v1";
const publicKey = import.meta.env?.VITE_PAYMENT_PUBLIC_KEY ?? "";

export async function tokenizeCard(input: { number: string; expMonth: string; expYear: string; cvc: string; cardHolder: string }) {
  if (!publicKey) throw new Error("Payment provider Sandbox public key is not configured");
  const response = await fetch(`${baseUrl}/tokens/cards`, { method: "POST", headers: { Authorization: `Bearer ${publicKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ number: input.number, exp_month: input.expMonth, exp_year: input.expYear, cvc: input.cvc, card_holder: input.cardHolder }) });
  const body = (await response.json()) as { data?: { id?: string } };
  if (!response.ok || !body.data?.id) throw new Error("Payment provider could not tokenize the card");
  return body.data.id;
}

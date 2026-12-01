const baseUrl = import.meta.env.VITE_WOMPI_BASE_URL ?? "https://api-sandbox.co.uat.wompi.dev/v1";
const publicKey = import.meta.env.VITE_WOMPI_PUBLIC_KEY ?? "";

export async function tokenizeCard(input: { number: string; expMonth: string; expYear: string; cvc: string; cardHolder: string }) {
  if (!publicKey) throw new Error("Wompi Sandbox public key is not configured");
  const response = await fetch(`${baseUrl}/tokens/cards`, { method: "POST", headers: { Authorization: `Bearer ${publicKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ number: input.number, exp_month: input.expMonth, exp_year: input.expYear, cvc: input.cvc, card_holder: input.cardHolder }) });
  const body = (await response.json()) as { data?: { id?: string } };
  if (!response.ok || !body.data?.id) throw new Error("Wompi could not tokenize the card");
  return body.data.id;
}

export async function getAcceptance() {
  if (!publicKey) throw new Error("Wompi Sandbox public key is not configured");
  const response = await fetch(`${baseUrl}/merchants/info`, { headers: { "x-merchant-public-key": publicKey } });
  const body = (await response.json()) as { data?: { presigned_acceptance?: { acceptance_token: string; permalink: string }; presigned_personal_data_auth?: { acceptance_token: string; permalink: string } } };
  if (!response.ok || !body.data?.presigned_acceptance || !body.data.presigned_personal_data_auth) throw new Error("Wompi acceptance data is unavailable");
  return { acceptanceToken: body.data.presigned_acceptance.acceptance_token, acceptanceUrl: body.data.presigned_acceptance.permalink, personalDataAuthToken: body.data.presigned_personal_data_auth.acceptance_token, personalDataAuthUrl: body.data.presigned_personal_data_auth.permalink };
}

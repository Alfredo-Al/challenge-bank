# Payment flow and gateway integration

Source of truth: the provider's public docs (quick start + environments/keys). Verify endpoint
names, payload fields and the integrity-signature formula against them; do not rely on memory.
Test cards and sandbox behaviours also come from the docs, not invented.

## Backend sequence for "Pay"
1. Validate request (product exists, quantity ≤ stock, customer + delivery data valid).
2. Create `Transaction` in `PENDING` with a unique `reference`; return its id.
3. Call the gateway (sandbox) with the card token, acceptance token and integrity signature.
4. Resolve final status: poll until it leaves pending (timeout + max attempts + backoff).
   Webhook optional — don't build both unless needed.
5. Update the transaction. If `APPROVED`: assign the delivery and decrement stock atomically
   (one DB transaction, conditional `UPDATE ... WHERE stock >= qty`) so buyers cannot oversell.
6. Return the final status.

## Rules
- Tokenization is client → gateway with the PUBLIC key; the backend only receives the token
  (+ brand/last4). Private key and integrity secret are backend-only.
- Idempotency: repeating "pay" for the same reference never charges or decrements stock twice
  (unique `reference` constraint + status check).
- Gateway timeout/5xx → transaction `ERROR` (recoverable), stock untouched, clear message.
- Fees (base, delivery) come from config and are applied server-side.
- Sandbox only: base URL and keys from env.

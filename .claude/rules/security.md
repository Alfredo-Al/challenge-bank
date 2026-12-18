# Security (single source for sensitive-data rules)

- Credentials: never write keys, tokens, passwords or logins into code, docs, tests, commit
  messages, Claude settings or chat. `.env` (git-ignored) + `.env.example` with empty
  placeholders. If a secret is committed, rotate it and clean the history.
- Card data: never persist or log PAN/CVC (not in Redux, localStorage, DB or logs). Keep them in
  component-local state while the modal is open and clear after tokenizing. Brand + last4 may be
  stored and shown masked (`**** 4242`).
- Logs: redact Authorization headers, tokens and payment payloads; never log full request bodies
  of payment calls.
- Never trust client-supplied amounts, fees or statuses: the server recomputes them.
- OWASP basics: input validation everywhere, parameterized queries (ORM), no stack traces in
  responses, `npm audit`, least-privilege DB user, rate limiting on payment endpoints.
- Headers: helmet on the API; CSP/HSTS/X-Content-Type-Options via CloudFront on the static site.
  HTTPS only in deployment. Check with Mozilla Observatory.
- CORS: explicit allowed origin, no wildcard in production.

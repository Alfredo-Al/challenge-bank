# Testing

- Jest in both packages. > 80% statements, branches, functions and lines, enforced with
  `coverageThreshold` so CI fails below it. Coverage is the floor, not the goal: test behaviour
  and edge cases, not getters or framework wiring.
- Backend:
  - Payment use case: success and each error path (out of stock, declined, gateway timeout/5xx,
    duplicate pay/idempotency), using a fake gateway and in-memory or mocked repositories.
  - Pure domain logic (fees/totals, status transitions), `Result` helper.
  - Controllers: status codes and validation errors with the service mocked.
  - Gateway adapter with a mocked HTTP client (approved, declined, timeout, 5xx).
- Frontend:
  - Slices/selectors, card validators (Luhn, expiry, brand), formatters.
  - Components with React Testing Library, queried by role/label: modal validation, summary
    totals, final status, resume after reload. API client mocked; no real network.
- Assert on outcomes, not on internal calls, unless the call is the outcome (e.g. "gateway not
  charged twice"). No snapshot tests as a coverage shortcut. Avoid duplicated setup: use small
  builders/fixtures.
- Write the test with the code (same commit or the next). Test names describe behaviour.
- Paste the coverage summary into `README.md` once it passes.

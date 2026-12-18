---
description: Pre-delivery checklist against the evaluation rubric
---

Run the checks and report pass/fail per item with evidence (command output, file paths):

1. README: setup, env variables, data model, API docs link (Swagger/Postman), coverage results, deployed URLs.
2. Full checkout flow works end to end in the sandbox (5 steps), including refresh recovery at every step.
3. API: endpoints for stock, transactions, customers, deliveries; validations and status codes.
4. Coverage > 80% in backend and frontend (`npm run test:cov` in each); paste the summary.
5. Architecture: no business logic in controllers; use cases return Result (ROP); ports/adapters respected.
6. Security: no secrets in the repo or history, no card data persisted or logged, security headers, HTTPS.
7. UI: fits iPhone SE size, no overflow, images optimized, works in Chrome/Firefox/Safari.
8. Deployment: frontend and API reachable over HTTPS and connected to each other.
9. Repo hygiene: public, name without the provider's company name, meaningful commit history.

# Git workflow

- One feature per branch (`feat/product-page`, `feat/payment-use-case`, `test/backend-coverage`),
  merged through a pull request into `main`.
- Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), small and frequent — the commit
  history is evaluated and must show genuine progress.
- Public GitHub repository. Name it generically (e.g. `checkout-store`); do not include the payment
  provider's company name in the repo name, description, README title or branch names.
- Do not push, force-push or open PRs without the user asking.
- Never commit `.env`, build output, `node_modules`, coverage reports or credentials.

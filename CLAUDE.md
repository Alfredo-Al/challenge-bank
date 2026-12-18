# Checkout Store — Project Guide

Single-product store with a 5-step credit-card checkout (sandbox payments only).
Detailed rules live in `.claude/rules/` and are loaded automatically.

## Engineering stance
Meet every requirement of the technical test, with the simplest design that does it well.
Code should read like a senior wrote it: no over-engineering, no duplication, no N+1 queries,
no junior shortcuts. Follow existing patterns in the repo. See `.claude/rules/engineering.md`.

## Flow (never break this order)
1. Product page (stock, description, price) →
2. Credit card + delivery info (modal) →
3. Summary (product amount + base fee + delivery fee, in a backdrop) →
4. Final status (approved / declined / error) →
5. Product page with refreshed stock.

## Stack (defaults — confirm before changing)
- Monorepo: `backend/` (NestJS + TypeScript + PostgreSQL) and `frontend/` (React + TypeScript + Redux Toolkit + Vite).
- Tests: Jest in both packages, coverage > 80%.
- Deploy: AWS (frontend S3 + CloudFront, backend ECS/Lambda, RDS PostgreSQL).

## Commands
- Backend: `cd backend && npm run start:dev | test | test:cov | lint`
- Frontend: `cd frontend && npm run dev | test | test:cov | lint | build`

## Hard rules
- Payments run ONLY against the sandbox environment.
- Never expose secrets or persist/log card number or CVC (details in `.claude/rules/security.md`).
- The public repo, its name and README must not use the payment provider's company name.
- Small commits on feature branches (`feat/...`, `fix/...`, `test/...`); the history must show real progress.
- Update `README.md` as you go (data model, API docs link, coverage results, deploy URLs).

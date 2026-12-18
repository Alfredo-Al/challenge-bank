# Challenge Bank Store

Technical challenge project built with React, NestJS, TypeScript and PostgreSQL.

## Current scope

The project implements a mobile-oriented React SPA and a NestJS API for a single-product checkout. It includes customer and delivery onboarding, stock reservations, Sandbox card tokenization/payment processing, payment polling, and a deterministic Mock provider for local tests.

## Local setup

Start PostgreSQL:

```bash
docker compose up -d
```

The project exposes PostgreSQL on local port `5433` to avoid conflicts with an existing PostgreSQL installation.

Backend:

```bash
cd backend
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run start:dev
```

Frontend:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Useful URLs:

- Frontend: http://localhost:5173
- API: http://localhost:3001
- Swagger: http://localhost:3001/api/docs
- Health: http://localhost:3001/health

## Payment safety

Card fields are validated and tokenized in the browser. Raw card data is never sent to or stored by our backend. The backend receives only the provider card token and acceptance data. The application uses the Sandbox payment provider configured through the server environment.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the application and checkout diagrams.

The API follows a layered/hexagonal structure: controllers only translate HTTP requests, application services hold business rules, and payment providers implement the `PaymentGateway` port. PostgreSQL is accessed through TypeORM repositories. Pending external payments are polled by a NestJS scheduled job; terminal results update the payment, sale, delivery and inventory in one database transaction.

## Data model

```text
customers 1───* sales 1───* sale_items ───1 products
sales 1───1 deliveries
sales 1───1 payment_transactions
sales 1───1 inventory_reservations ───1 products
business_parameters stores fees and reservation rules
```

Products are seeded by `npm run db:seed`. There is intentionally no product-creation endpoint.

## API

Interactive Swagger documentation is available at `http://localhost:3001/api/docs`.

Main endpoints:

| Method | Path | Purpose | Main responses |
|---|---|---|---|
| GET | `/api/v1/products`, `/api/v1/products/:id` | Product, price and available stock | 200, 404 |
| POST | `/api/v1/customers` | Create or update a customer by email | 201, 400 |
| POST | `/api/v1/sales` | Reserve stock and open a PENDING sale with server-side totals. Idempotent: repeating the key returns the same sale | 201, 400, 404, 409 (no stock / key reused for another purchase) |
| GET | `/api/v1/sales/:id/status` | Sale, payment and reservation status (used to recover after a refresh) | 200, 404 |
| GET | `/api/v1/payments/acceptance` | Provider acceptance tokens | 200, 502 |
| POST | `/api/v1/payments/process` | Charge the sale with the card token | 201, 400, 404, 409 (reservation expired), 502 |
| GET | `/api/v1/deliveries/:saleId` | Delivery data and status (READY once paid) | 200, 404 |
| GET | `/api/v1/health` | Health check | 200 |

### Payment consistency

- **One charge per sale.** Before calling the provider, the payment is marked as sent under a row lock. A double click or a retry returns the current status without a second charge. The provider reference is the payment's unique key, which the provider accepts only once.
- **Never charge expired stock.** A payment is refused (409) once its 15-minute reservation is over. The expiry job only releases reservations whose payment was never sent. A sent payment keeps its stock until the provider's result arrives, either in the response or through the 30-second status polling.
- **Stock moves atomically** with the result in one DB transaction: approved confirms it and readies the delivery; declined or error returns it.
- **Trusted data only.** The amount comes from the sale and the customer email from the database, never from the client.
- **Known limit.** If the provider accepts a charge but its response is lost (network timeout), the payment returns to "not sent" and a retry is rejected by the provider as a duplicate reference. Reconciling it would need a lookup by reference or the provider's webhook, which this project does not implement.

## Five-step checkout

```text
Product and stock → card/delivery information → summary → final status → product with refreshed stock
```

The frontend uses Redux Toolkit for product state. Non-sensitive checkout progress is persisted locally; raw card number, expiry and CVV are never persisted.

## Tests

```bash
cd backend
npm test
npm run test:cov
npm run test:e2e

cd ../frontend
npm test
npm run test:cov
npm run build
```

Tests use Jest (required by the challenge). Both packages measure **all source files**. Each one fails the run below **80% on statements, branches, functions or lines** (`coverageThreshold`).

| Package | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| Backend | 102 | 99.32% | 90.23% | 100% | 100% |
| Frontend | 50 | 100% | 94.87% | 100% | 100% |

- **Backend:** unit tests with in-memory fakes for every service (sales, payments settlement and polling, inventory expiry, products, customers, deliveries), the payment-provider adapter (mocked `fetch`: approved, declined, pending, provider errors), the controllers (including `Result` to HTTP mapping), the DTO validation and the HTTP exception filter. Excluded from the measurement: `main.ts`, `*.module.ts` and `database/**` (entities, migrations, data source, seed). They hold no logic; the e2e suite and the deployed app exercise them.
- **Frontend:** React Testing Library tests for each screen of the flow, run against the real routes and Redux store with only the network mocked. They cover:
  - product, quantity and gallery;
  - card/delivery form: formatting, VISA/Mastercard detection, Luhn, expiry, CVV and terms validation, and that the card number and CVV never reach `localStorage`;
  - summary totals and payment;
  - final status: approved, declined, polling while pending, recovery after refresh.

  Card validators, the Redux slice and the card tokenizer have their own unit tests. Only `main.tsx` (DOM mount) is excluded.

## Cloud deployment

The app runs on AWS (Free plan), defined as code in [infra/template.yaml](infra/template.yaml) (CloudFormation):

- **Frontend:** private S3 bucket behind CloudFront, served over HTTPS with security headers (CSP, HSTS, nosniff, frame-deny).
- **API:** NestJS + PostgreSQL in Docker Compose on one EC2 t3.micro. CloudFront routes `/api/*` to it, so the app and the API share one HTTPS origin (no CORS). The instance accepts traffic only from CloudFront's origin-facing IPs with a shared secret header, and has no SSH port (it's administered through SSM).

Deployed URLs:

- App: https://d3dx8hccq8m778.cloudfront.net
- Swagger (public): https://d3dx8hccq8m778.cloudfront.net/api/docs
- Security headers: Mozilla Observatory grade **A+** (125/100, 12/12 tests passed). See the [report](https://developer.mozilla.org/en-US/observatory/analyze?host=d3dx8hccq8m778.cloudfront.net).

Step-by-step instructions: [infra/README.md](infra/README.md).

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

Environment variables (templates with empty values in `backend/.env.example` and `frontend/.env.example`; real values never go into git):

| Variable | Package | Required | Purpose |
|---|---|---|---|
| `NODE_ENV` | backend | no (`development`) | `production` makes every variable below mandatory: the API refuses to start if one is missing |
| `PORT` | backend | no (`3001`) | HTTP port of the API |
| `DATABASE_URL` | backend | production | PostgreSQL connection string. Locally defaults to the `docker compose` database; in production `docker-compose.prod.yml` builds it from `POSTGRES_PASSWORD` |
| `POSTGRES_PASSWORD` | server `.env` | production | Password of the production database container |
| `PAYMENT_API_BASE_URL` | backend | production | Payment provider **sandbox** base URL (ends in `/v1`) |
| `PAYMENT_PUBLIC_KEY` | backend | production | Public sandbox key, used to read the acceptance tokens |
| `PAYMENT_PRIVATE_KEY` | backend | production | Private sandbox key, used to create and query transactions. Secret |
| `PAYMENT_INTEGRITY_SECRET` | backend | production | Signs each charge (`reference + amount + currency + secret`, SHA-256). Secret |
| `FRONTEND_ORIGIN` | backend | production | Comma-separated origins allowed by CORS (no wildcard) |
| `ORIGIN_SECRET` | backend | production | ≥ 32 chars; CloudFront sends it in `X-Origin-Verify` and the API rejects requests without it. Secret |
| `VITE_API_URL` | frontend | no | API base URL. Local: `http://localhost:3001/api/v1`; production builds use the same-origin `/api/v1` |
| `VITE_PAYMENT_API_BASE_URL` | frontend | yes | Sandbox base URL the browser uses to tokenize the card |
| `VITE_PAYMENT_PUBLIC_KEY` | frontend | yes | Public sandbox key (public by design; never the private key) |

The GitHub deploy workflow reads `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN` and the two `VITE_PAYMENT_*` values from repository variables (see [How to deploy](#how-to-deploy)).

Useful URLs:

- Frontend: http://localhost:5173
- API: http://localhost:3001
- Swagger: http://localhost:3001/api/docs
- Health: http://localhost:3001/health

## Payment safety

Card fields are validated and tokenized in the browser. Raw card data is never sent to or stored by our backend. The backend receives only the provider card token and acceptance data. The application uses the Sandbox payment provider configured through the server environment.

API hardening: `helmet` sets security headers on every response (CSP, HSTS, `nosniff`, frame and cross-origin policies); `POST /payments/process` and `POST /sales` accept 10 attempts per minute per client and then answer `429` with `Retry-After` (against card testing and stock hoarding); every DTO is validated with unknown fields rejected; CORS allows only `FRONTEND_ORIGIN`; and in production the API only answers requests that come through CloudFront.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the application and checkout diagrams.

The API follows a layered/hexagonal structure: controllers only translate HTTP requests, application services hold business rules, and payment providers implement the `PaymentGateway` port. PostgreSQL is accessed through TypeORM repositories. Pending external payments are polled by a NestJS scheduled job; terminal results update the payment, sale, delivery and inventory in one database transaction.

## Data model

```mermaid
erDiagram
    customers ||--o{ sales : places
    sales ||--|{ sale_items : contains
    products ||--o{ sale_items : "sold as"
    sales ||--|| deliveries : "ships with"
    sales ||--|{ payment_transactions : "paid by"
    sales ||--|{ inventory_reservations : holds
    products ||--o{ inventory_reservations : "reserved by"

    products {
        uuid id PK
        varchar name
        text description
        bigint price_cop
        int stock_available
        int stock_reserved
        bool is_active
    }
    customers {
        uuid id PK
        varchar name
        varchar email UK
        varchar phone
    }
    sales {
        uuid id PK
        uuid customer_id FK
        varchar status "PENDING | APPROVED | DECLINED | EXPIRED | CANCELLED"
        bigint base_fee_cop
        bigint delivery_fee_cop
        bigint total_cop
        varchar idempotency_key UK
        timestamptz reservation_expires_at
    }
    sale_items {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        varchar product_name "snapshot at purchase time"
        bigint unit_price_cop
        int quantity
        bigint subtotal_cop
    }
    deliveries {
        uuid id PK
        uuid sale_id FK,UK
        varchar recipient_name
        varchar recipient_phone
        varchar address
        varchar city
        varchar status "PENDING | READY | SHIPPED | DELIVERED | CANCELLED"
    }
    payment_transactions {
        uuid id PK
        uuid sale_id FK
        varchar provider_reference "provider transaction id"
        varchar status "PENDING | APPROVED | DECLINED | ERROR"
        bigint amount_cop
        varchar idempotency_key UK
        timestamptz submitted_at "set once the charge is sent"
    }
    inventory_reservations {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        int quantity
        varchar status "ACTIVE | CONFIRMED | RELEASED | EXPIRED"
        timestamptz expires_at
    }
    business_parameters {
        uuid id PK
        varchar key UK "BASE_FEE_COP | DELIVERY_FEE_COP | RESERVATION_MINUTES"
        bigint integer_value
    }
```

- Money is stored as integer pesos (`bigint`, COP); there are no floats anywhere.
- Fees and the reservation time live in `business_parameters`, so the server computes every amount; the client never sends one.
- Creating a sale moves units from `stock_available` to `stock_reserved` through an `inventory_reservations` row. An approved payment confirms it; a declined payment or an expired reservation gives the units back.
- `idempotency_key` is unique on sales and payments, so a repeated request reuses the same sale and is never charged twice.
- `sale_items` keeps the product name and unit price at purchase time, so later price changes do not alter past sales.
- Every timestamp table also has `created_at` / `updated_at` (omitted above). Foreign keys and filtered columns (`status`, `expires_at`) are indexed.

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

The frontend uses Redux Toolkit. The checkout is a state machine: a single `step` in the store (`details` → `summary` → `result`) decides which screen is shown over the product page. Only what is needed to resume after a refresh is saved in `localStorage` (step, selection, idempotency key, delivery details, sale, card brand + last 4, status). On reload the sale status is fetched again. The card number, CVV and payment tokens are never saved; after a refresh on the summary the customer types the card again and keeps the same sale and reservation.

Product photos are WebP (19–59 KB, down from 1.6–1.9 MB PNGs). The visible photo has fixed `width`/`height` (no layout shift) and loads with high priority; the gallery thumbnails are 128×192 and load lazily.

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
| Backend | 109 | 100% | 92.4% | 100% | 100% |
| Frontend | 86 | 99.65% | 94.08% | 100% | 100% |

- **Backend:** unit tests with in-memory fakes for every service (sales, payments settlement and polling, inventory expiry, products, customers, deliveries), the payment-provider adapter (mocked `fetch`: approved, declined, pending, provider errors), the controllers (including `Result` to HTTP mapping), the DTO validation and the HTTP exception filter. Excluded from the measurement: `main.ts`, `*.module.ts` and `database/**` (entities, migrations, data source, seed). They hold no logic; the e2e suite and the deployed app exercise them.
- **Frontend:** React Testing Library tests for each screen of the flow, run against the whole app and a real Redux store (resumed at any checkout step) with only the network mocked. They cover:
  - product, quantity and gallery;
  - card/delivery form: formatting, VISA/Mastercard detection, Luhn, expiry, CVV and terms validation, Escape/backdrop closing, and that the card number, CVV and payment tokens never reach the saved checkout;
  - summary totals, payment, re-entering the card after a refresh and a reservation that expired meanwhile;
  - final status: approved, declined, cancelled, expired, and bounded polling with backoff while pending.

  The checkout slice (step machine and thunks), its persistence, the card validators and the card tokenizer have their own unit tests. Only `main.tsx` (DOM mount) is excluded.

## Cloud deployment

The app runs on AWS (Free plan), defined as code in [infra/template.yaml](infra/template.yaml) (CloudFormation):

- **Frontend:** private S3 bucket behind CloudFront, served over HTTPS with security headers (CSP, HSTS, nosniff, frame-deny).
- **API:** NestJS + PostgreSQL in Docker Compose on one EC2 t3.micro. CloudFront routes `/api/*` to it, so the app and the API share one HTTPS origin (no CORS). The instance accepts traffic only from CloudFront's origin-facing IPs with a shared secret header, and has no SSH port (it's administered through SSM).

Deployed URLs:

- App: https://d3dx8hccq8m778.cloudfront.net
- Swagger (public): https://d3dx8hccq8m778.cloudfront.net/api/docs
- Security headers: Mozilla Observatory grade **A+** (125/100, 12/12 tests passed). See the [report](https://developer.mozilla.org/en-US/observatory/analyze?host=d3dx8hccq8m778.cloudfront.net).

### How to deploy

Production is released by merging into the `production` branch: a GitHub Actions workflow runs both test suites and, if they pass, deploys the API and then the SPA. The pieces are:

| Piece | Defined in | What it does |
|---|---|---|
| Infrastructure | [infra/template.yaml](infra/template.yaml) | CloudFormation: S3, CloudFront, EC2, security group, IAM roles (instance and GitHub deploy), usage budget |
| Pipeline | [.github/workflows/deploy.yml](.github/workflows/deploy.yml) | On push to `production`: tests with coverage threshold, then the two release scripts with short-lived AWS credentials (OIDC); no AWS keys stored in GitHub |
| API + PostgreSQL | [docker-compose.prod.yml](docker-compose.prod.yml), [backend/Dockerfile](backend/Dockerfile) | Containers on the EC2 host. On start, the entrypoint runs the migrations and the idempotent seed, then the API |
| API release | [scripts/deploy-backend.sh](scripts/deploy-backend.sh) | Through SSM: checks out the branch on the instance (`git fetch` + `git checkout -B`), `docker compose up -d --build`, waits for `/health` |
| Frontend release | [scripts/deploy-frontend.sh](scripts/deploy-frontend.sh) | Builds the SPA, syncs it to S3 (hashed assets cached forever, `index.html` always revalidated) and invalidates CloudFront |

**Prerequisites:** AWS CLI v2 configured for the target account and region (`export AWS_REGION=us-east-2`), the Session Manager plugin, and the branch to deploy pushed to the public GitHub repository (the instance clones it).

**First deployment** (full commands in [infra/README.md](infra/README.md)):

1. **Create the stack.** `aws cloudformation deploy` with `infra/template.yaml`. Parameters: the CloudFront prefix list id, a random `OriginSecret` (≥ 32 chars), the repository URL, the GitHub `owner/repo` allowed to deploy, the sandbox API origin (allowed in the CSP) and, optionally, an alert e-mail. CloudFront takes 5–10 minutes. The stack outputs the app URL, bucket, distribution id, instance id and the deploy role ARN.
2. **Create the server `.env`.** Open an SSM session on the instance and write `/opt/app/backend/.env` with `POSTGRES_PASSWORD`, the sandbox `PAYMENT_*` variables, `FRONTEND_ORIGIN` (the CloudFront URL) and `ORIGIN_SECRET` (same value as the stack parameter). Secrets live only on the server; they never go through git. The API refuses to start if one is missing.
3. **Configure the pipeline.** In the GitHub repository (Settings → Secrets and variables → Actions → Variables) add `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN` (stack output), `VITE_PAYMENT_API_BASE_URL` and `VITE_PAYMENT_PUBLIC_KEY` (public sandbox key only, never the private one). None of them is a secret.
4. **Release.** Merge `master` into `production` (or push to it). The first API build takes several minutes on a t3.micro. The workflow can also be rerun from the Actions tab.
5. **Verify.** `curl $APP/api/v1/products` returns the seeded product, `$APP` carries the security headers, and port 80 of the instance is unreachable directly (see the checks in [infra/README.md](infra/README.md#verify)).

**Later releases:**

- Code change: merge it into `master`, then open a pull request from `master` to `production`. Merging it deploys; one release runs at a time and a failing test stops it before anything is touched.
- Manual release (e.g. pipeline unavailable): with AWS CLI credentials, `./scripts/deploy-backend.sh` (deploys `production` by default; `BRANCH=<branch>` for another) and `./scripts/deploy-frontend.sh` with the two `VITE_PAYMENT_*` variables exported.
- Infrastructure change: rerun step 1 with the same parameters.
- Database schema change: add a TypeORM migration; it runs automatically when the API container starts.

**Caveats:** do not stop the EC2 instance, because its public DNS (the CloudFront origin) changes on stop/start and step 1 must be rerun. The API runs as a single instance with a single database on the same host, which is enough for this challenge but has no redundancy. To tear everything down, empty the bucket and delete the stack (command in [infra/README.md](infra/README.md#update--tear-down)).

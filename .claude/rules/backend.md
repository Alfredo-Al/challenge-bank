# Backend conventions (NestJS + TypeScript)

- Strict TypeScript (`strict: true`).
- Endpoints (REST, correct HTTP semantics and status codes):
  - `GET /products`, `GET /products/:id` — stock + price.
  - `POST /customers`, `POST /deliveries`.
  - `POST /transactions` → 201 with PENDING transaction; `POST /transactions/:id/pay` (or
    equivalent) → result; `GET /transactions/:id` → status (recovery after refresh).
- DTOs validated with `class-validator` via a global `ValidationPipe` (whitelist +
  forbidNonWhitelisted + transform). Consistent error body `{ statusCode, error, message, details? }`.
- Validate real-life cases: quantity ≤ 0 or > stock, malformed email/phone, duplicated
  submission, product without stock, unknown ids, gateway failures.
- Database: PostgreSQL + TypeORM, migrations (no `synchronize` outside local dev), seed script
  with dummy products. No endpoint to create products. Query rules in `engineering.md`.
- Swagger via `@nestjs/swagger`; link in README.
- Config via `@nestjs/config` with schema validation; fail fast when a variable is missing.
- Logging with Nest `Logger` (structured, no `console.log`). What must never be logged: see `security.md`.

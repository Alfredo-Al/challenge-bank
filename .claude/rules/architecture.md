# Architecture

## Backend: Hexagonal, scaled to the problem
Organise by feature module (Nest-idiomatic) and apply ports & adapters where an external system
is involved. Do not build empty layers.
```
backend/src/
  <feature>/                 # products, customers, deliveries, payments, ...
    <feature>.module.ts
    <feature>.controller.ts  # interface: DTOs, validation, Result → HTTP
    <feature>.service.ts     # use case(s) / application logic
    dto/
    application/             # only when needed: ports (e.g. payment-gateway.port.ts)
    infrastructure/          # only when needed: adapters (e.g. HTTP gateway client)
  database/                  # TypeORM entities, migrations, data source, seed
  common/                    # cross-cutting: exception filter, Result helper, guards
```
- Dependency direction: controllers/adapters → services/use cases → domain/ports. Domain logic
  (fee/total calculation, status transitions) has no framework imports.
- Ports exist for the payment gateway (and other external systems). Simple CRUD reads
  (`GET /products`) use the TypeORM repository directly from the service — no extra layer.
- Controllers: validate input, call one service method, map the result. No business logic.

## Railway Oriented Programming (where it adds value)
- The payment flow (validate → create PENDING → charge → resolve → update stock) returns a
  `Result<T, E>` with typed domain errors (`OutOfStock`, `PaymentDeclined`,
  `GatewayUnavailable`, …); the first `Err` short-circuits.
- Keep the helper tiny (`ok`, `err`, `map`, `flatMap`) in `common/result.ts`, unit-tested.
  No FP library, no wrapping trivial reads in `Result`.
- One place maps domain errors to HTTP codes (400/404/409/422/502).

## Domain model (minimum)
- `Product` (id, name, description, price in cents, stock, image).
- `Customer` (id, name, email, phone).
- `Delivery` (id, customerId, address, city, notes, delivery fee).
- `Transaction` (id, reference unique, productId, customerId, deliveryId, amounts, status
  `PENDING|APPROVED|DECLINED|ERROR`, gateway id, timestamps).
- Money is an integer in cents (COP). Never floats.
- Document the data model (ER diagram or table) in `README.md`.

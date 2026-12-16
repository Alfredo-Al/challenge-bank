# Architecture

```mermaid
flowchart LR
  Browser[React frontend] -->|REST JSON| API[NestJS API]
  API --> App[Application services]
  App --> DB[(PostgreSQL)]
  App --> Gateway[PaymentGateway port]
  Gateway --> Provider[Sandbox payment adapter]
```

## Checkout flow

```mermaid
sequenceDiagram
  participant UI as Browser
  participant API as NestJS
  participant DB as PostgreSQL
  participant Pay as Payment provider
  UI->>API: Create customer and checkout
  API->>DB: Lock product row
  API->>DB: Calculate totals and reserve stock
  API->>DB: Create pending sale/payment
  API-->>UI: Safe sale summary
  UI->>API: Process payment with provider token
  API->>Pay: PaymentGateway.process
  Pay-->>API: Approved/declined/pending/error
  API->>DB: Confirm or release reservation
  API-->>UI: Transaction status
```

The browser never sends raw card data to the backend. The backend remains authoritative for prices, fees, inventory and transaction status.

The Sandbox adapter tokenizes/creates payments through the provider API and a scheduled backend job polls pending transactions until they reach a terminal state. Tests replace the payment port directly with a test double, so test-only behavior is not part of the runtime application.

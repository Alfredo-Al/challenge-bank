# Architecture

```mermaid
flowchart LR
  Browser[React frontend] -->|REST JSON| API[NestJS API]
  API --> App[Application services]
  App --> DB[(PostgreSQL)]
  App --> Gateway[PaymentGateway port]
  Gateway --> Mock[MockPaymentAdapter]
  Gateway -. future .-> Wompi[Wompi adapter]
```

## Checkout flow

```mermaid
sequenceDiagram
  participant UI as Browser
  participant API as NestJS
  participant DB as PostgreSQL
  participant Pay as Mock gateway
  UI->>API: Create customer and checkout
  API->>DB: Lock product row
  API->>DB: Calculate totals and reserve stock
  API->>DB: Create pending sale/payment
  API-->>UI: Safe sale summary
  UI->>API: Process configured mock outcome
  API->>Pay: PaymentGateway.process
  Pay-->>API: Approved/declined/pending/error
  API->>DB: Confirm or release reservation
  API-->>UI: Transaction status
```

The browser never sends raw card data to the backend. The backend remains authoritative for prices, fees, inventory and transaction status.

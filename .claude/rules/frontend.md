# Frontend conventions (React SPA + Redux)

- React + TypeScript, Redux Toolkit (Flux: actions → reducers → store → views).
- Mobile first: must look right on iPhone SE (750×1334 px) and scale up; flexbox/grid, no
  overflow outside the viewport; check modal and backdrop at that size.
- Steps: `ProductPage → CardAndDeliveryModal → SummaryBackdrop → FinalStatus → ProductPage`.
  The current step lives in the store as a single enum (state machine), not scattered booleans.
- Resilience: persist only what is needed to resume (step, product/quantity, delivery data,
  transaction id, status, card brand + last4) with `redux-persist` or a small middleware. On
  reload, rehydrate; if a transaction id exists, re-fetch its status. Card data rules: `security.md`.
- Card form: Luhn, expiry not in the past, CVC length by brand, name required; detect
  VISA / MasterCard and show the logo. Format input as the user types.
- Delivery form: required fields, email/phone validation, clear inline errors.
- Accessibility: labels, focus management in modal, Escape to close, `aria-*` on backdrop.
- Images: sized, lazy-loaded, no layout shift.
- API access through a single client module; explicit loading / error / retry states.
- Presentational components + hooks/containers; validators and formatters are pure functions
  outside JSX. Don't create a component, hook or slice that is used once and adds no clarity.

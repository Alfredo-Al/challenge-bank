# Wompi Challenge Store

Technical challenge project built with React, NestJS, TypeScript and PostgreSQL.

## Current scope

The project currently includes the backend commerce foundation, inventory reservation flow, deterministic mock payment adapter, and the initial React checkout experience. No real financial transaction is performed and Wompi has not been integrated.

## Local setup

Start PostgreSQL:

```bash
docker compose up -d postgres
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

Phase one uses a deterministic mock payment provider. Card fields are validated in the browser and are not sent to or stored by the backend. Real Wompi integration is reserved for a later phase.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the application and checkout diagrams.

## Tests

```bash
cd backend
npm test
npm run test:e2e

cd ../frontend
npm test
npm run build
```

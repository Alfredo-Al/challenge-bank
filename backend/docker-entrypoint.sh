#!/bin/sh
# Bring the schema up to date and seed (both idempotent), then hand PID 1 to the API.
set -e
node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
node dist/database/seed.js
exec node dist/main.js

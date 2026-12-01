import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/wompi_challenge' });
await client.connect();
try {
  await client.query(`INSERT INTO business_parameters (key, integer_value, description) VALUES ('BASE_FEE_COP', 5000, 'Mandatory base fee in COP'), ('DELIVERY_FEE_COP', 10000, 'Delivery fee in COP'), ('RESERVATION_MINUTES', 15, 'Pending inventory reservation duration') ON CONFLICT (key) DO NOTHING`);
  await client.query(`INSERT INTO products (name, description, price_cop, stock_available) SELECT 'Demo Product', 'A product for the Wompi technical challenge.', 250000, 100 WHERE NOT EXISTS (SELECT 1 FROM products)`);
} finally {
  await client.end();
}

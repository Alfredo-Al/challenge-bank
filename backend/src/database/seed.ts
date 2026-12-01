import 'reflect-metadata';
import { AppDataSource } from './data-source.js';
import { BusinessParameterKey } from './entities/business-parameter-key.js';

async function seed(): Promise<void> {
  await AppDataSource.initialize();
  await AppDataSource.query(`INSERT INTO business_parameters (key, integer_value, description) VALUES ('${BusinessParameterKey.BASE_FEE_COP}', 5000, 'Mandatory base fee in COP'), ('${BusinessParameterKey.DELIVERY_FEE_COP}', 10000, 'Delivery fee in COP'), ('${BusinessParameterKey.RESERVATION_MINUTES}', 15, 'Pending inventory reservation duration') ON CONFLICT (key) DO NOTHING`);
  await AppDataSource.query(`INSERT INTO products (name, description, price_cop, stock_available) SELECT 'Demo Product', 'A product for the Wompi technical challenge.', 250000, 100 WHERE NOT EXISTS (SELECT 1 FROM products)`);
  await AppDataSource.destroy();
}

await seed();

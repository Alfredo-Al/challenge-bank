import 'reflect-metadata';
import { AppDataSource } from './data-source.js';

async function seed(): Promise<void> {
  await AppDataSource.initialize();
  await AppDataSource.query(`INSERT INTO products (name, description, price_cop, stock_available) SELECT 'Demo Product', 'A product for the Wompi technical challenge.', 250000, 100 WHERE NOT EXISTS (SELECT 1 FROM products)`);
  await AppDataSource.destroy();
}

await seed();

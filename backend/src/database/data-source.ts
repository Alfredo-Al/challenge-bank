import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem } from './entities/index.js';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/wompi_challenge',
  entities: [Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});

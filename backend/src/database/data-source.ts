import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { BusinessParameter, Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem } from './entities/index.js';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/wompi_challenge',
  entities: [BusinessParameter, Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});

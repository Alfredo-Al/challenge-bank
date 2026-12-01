import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem } from './entities/index.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres' as const,
        url: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/wompi_challenge',
        entities: [Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem],
        synchronize: false,
        autoLoadEntities: true,
      }),
    }),
    TypeOrmModule.forFeature([Customer, Delivery, InventoryReservation, PaymentTransaction, Product, Sale, SaleItem]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

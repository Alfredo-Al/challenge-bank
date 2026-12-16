import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './database/database.module.js';
import { ProductsModule } from './products/products.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { DeliveriesModule } from './deliveries/deliveries.module.js';
import { SalesModule } from './sales/sales.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { HealthModule } from './health/health.module.js';
import { InventoryModule } from './inventory/inventory.module.js';
import { ConfigModule } from '@nestjs/config';
import Joi from 'joi';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        const { error, value } = Joi.object({
          PORT: Joi.number().port().default(3001),
          DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).default('postgres://postgres:postgres@localhost:5433/wompi_challenge'),
          PAYMENT_API_BASE_URL: Joi.string().uri().default('https://api-sandbox.co.uat.wompi.dev/v1'),
          PAYMENT_PUBLIC_KEY: Joi.string().allow('').optional(),
          PAYMENT_PRIVATE_KEY: Joi.string().allow('').optional(),
          PAYMENT_INTEGRITY_SECRET: Joi.string().allow('').optional(),
        }).validate(config, {
          abortEarly: false,
          allowUnknown: true,
        });
        if (error) throw error;
        return value;
      },
    }),
    DatabaseModule,
    ProductsModule,
    CustomersModule,
    DeliveriesModule,
    SalesModule,
    PaymentsModule,
    HealthModule,
    InventoryModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

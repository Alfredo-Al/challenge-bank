import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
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

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        const { error, value } = Joi.object({
          PORT: Joi.number().port().default(3001),
          DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).default('postgres://postgres:postgres@localhost:5433/wompi_challenge'),
          OBSERVE_APP_KEY: Joi.string().allow('').optional(),
          OBSERVE_APP_SECRET: Joi.string().allow('').optional(),
          WOMPI_BASE_URL: Joi.string().uri().default('https://api-sandbox.co.uat.wompi.dev/v1'),
          WOMPI_PUBLIC_KEY: Joi.string().allow('').optional(),
          WOMPI_PRIVATE_KEY: Joi.string().allow('').optional(),
          WOMPI_EVENTS_SECRET: Joi.string().allow('').optional(),
          WOMPI_INTEGRITY_SECRET: Joi.string().allow('').optional(),
          PAYMENT_PROVIDER: Joi.string().valid('MOCK', 'WOMPI').default('MOCK'),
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
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

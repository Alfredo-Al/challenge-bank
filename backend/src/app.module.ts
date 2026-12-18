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
        // In production every secret and URL must be present (fail fast); locally they may be blank.
        const isProduction = config.NODE_ENV === 'production';
        const requiredInProduction = (schema: Joi.StringSchema) => (isProduction ? schema.required() : schema.allow('').optional());
        const databaseUrl = Joi.string().uri({ scheme: ['postgres', 'postgresql'] });
        const { error, value } = Joi.object({
          NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
          PORT: Joi.number().port().default(3001),
          DATABASE_URL: isProduction ? databaseUrl.required() : databaseUrl.default('postgres://postgres:postgres@localhost:5433/checkout_store'),
          PAYMENT_API_BASE_URL: requiredInProduction(Joi.string().uri()),
          PAYMENT_PUBLIC_KEY: requiredInProduction(Joi.string()),
          PAYMENT_PRIVATE_KEY: requiredInProduction(Joi.string()),
          PAYMENT_INTEGRITY_SECRET: requiredInProduction(Joi.string()),
          FRONTEND_ORIGIN: requiredInProduction(Joi.string()),
          ORIGIN_SECRET: requiredInProduction(Joi.string().min(32)),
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

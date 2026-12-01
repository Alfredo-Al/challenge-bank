import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { InventoryExpirationService } from './inventory-expiration.service.js';

@Module({ imports: [ScheduleModule.forRoot()], providers: [InventoryExpirationService], exports: [InventoryExpirationService] })
export class InventoryModule {}

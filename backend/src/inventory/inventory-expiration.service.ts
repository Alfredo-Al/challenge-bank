import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { InventoryReservation, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';

@Injectable()
export class InventoryExpirationService {
  private readonly logger = new Logger(InventoryExpirationService.name);

  constructor(private readonly dataSource: DataSource) {}

  @Cron('0 * * * * *')
  async expireReservations(): Promise<void> {
    const expired = await this.dataSource.getRepository(InventoryReservation).find({ where: { status: ReservationStatus.ACTIVE } });
    for (const reservation of expired) {
      if (reservation.expiresAt > new Date()) continue;
      await this.release(reservation.id);
    }
  }

  async release(reservationId: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const reservation = await manager.findOne(InventoryReservation, { where: { id: reservationId }, lock: { mode: 'pessimistic_write' } });
      if (!reservation || reservation.status !== ReservationStatus.ACTIVE) return false;
      const product = await manager.findOne(Product, { where: { id: reservation.productId }, lock: { mode: 'pessimistic_write' } });
      if (!product) return false;
      const canReleaseStock = product.stockReserved >= reservation.quantity;
      if (canReleaseStock) {
        product.stockAvailable += reservation.quantity;
        product.stockReserved -= reservation.quantity;
        await manager.save(product);
      } else {
        this.logger.error(`Reservation ${reservation.id} has inconsistent reserved stock; marking it expired without changing product stock`);
      }
      reservation.status = ReservationStatus.EXPIRED;
      reservation.releasedAt = new Date();
      await manager.save(reservation);
      await manager.update(Sale, { id: reservation.saleId, status: SaleStatus.PENDING }, { status: SaleStatus.EXPIRED });
      this.logger.log(`Released expired reservation ${reservation.id}`);
      return true;
    });
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, IsNull, LessThanOrEqual } from 'typeorm';
import { InventoryReservation, PaymentStatus, PaymentTransaction, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';

export const RESERVATION_EXPIRED_REASON = 'Reservation expired before the payment was sent';

@Injectable()
export class InventoryExpirationService {
  private readonly logger = new Logger(InventoryExpirationService.name);

  constructor(private readonly dataSource: DataSource) {}

  @Cron('0 * * * * *')
  async expireReservations(): Promise<void> {
    const expired = await this.dataSource.getRepository(InventoryReservation).find({
      select: { id: true },
      where: { status: ReservationStatus.ACTIVE, expiresAt: LessThanOrEqual(new Date()) },
    });
    for (const { id } of expired) await this.release(id);
  }

  /** Returns the reserved units to stock, unless the payment already went to the provider. */
  async release(reservationId: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const candidate = await manager.findOne(InventoryReservation, { where: { id: reservationId } });
      if (!candidate || candidate.status !== ReservationStatus.ACTIVE) return false;

      // Lock the payment first, as payment processing does, so the two never deadlock. Only a payment that was
      // never sent is closed; a sent one keeps its reservation until the provider result settles it.
      const closed = await manager.update(
        PaymentTransaction,
        { saleId: candidate.saleId, status: PaymentStatus.PENDING, submittedAt: IsNull() },
        { status: PaymentStatus.ERROR, failureReason: RESERVATION_EXPIRED_REASON },
      );
      if (!closed.affected) return false;

      const reservation = await manager.findOne(InventoryReservation, { where: { id: reservationId }, lock: { mode: 'pessimistic_write' } });
      const product = reservation && (await manager.findOne(Product, { where: { id: reservation.productId }, lock: { mode: 'pessimistic_write' } }));
      if (!reservation || !product) throw new Error(`Reservation ${reservationId} lost its product while expiring`);
      if (product.stockReserved >= reservation.quantity) {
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

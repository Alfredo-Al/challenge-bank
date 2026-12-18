import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { err, ok, type Result } from '../common/result.js';
import { Delivery, DeliveryStatus, InventoryReservation, PaymentStatus, PaymentTransaction, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';
import { PAYMENT_GATEWAY } from './application/payment-gateway.port.js';
import type { PaymentGateway, PaymentOutcome, PaymentResult } from './application/payment-gateway.port.js';
import { ProcessPaymentDto } from './dto/process-payment.dto.js';
import type { PaymentError } from './payment.errors.js';

export interface PaymentSummary {
  saleId: string;
  saleStatus: SaleStatus;
  paymentStatus: PaymentStatus;
  providerReference: string | null;
}

const STATUS_BY_OUTCOME: Record<PaymentOutcome, PaymentStatus> = {
  APPROVED: PaymentStatus.APPROVED,
  DECLINED: PaymentStatus.DECLINED,
  PENDING: PaymentStatus.PENDING,
  ERROR: PaymentStatus.ERROR,
};

const LOCK = { mode: 'pessimistic_write' } as const;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async process(input: ProcessPaymentDto): Promise<Result<PaymentSummary, PaymentError>> {
    const pending = await this.dataSource.getRepository(PaymentTransaction).findOne({ where: { saleId: input.saleId, status: PaymentStatus.PENDING } });
    if (!pending) return err('PENDING_PAYMENT_NOT_FOUND');

    let result: PaymentResult;
    try {
      result = await this.gateway.process({
        amountCop: Number(pending.amountCop),
        idempotencyKey: pending.idempotencyKey,
        outcome: input.outcome,
        providerCardToken: input.providerCardToken,
        acceptanceToken: input.acceptanceToken,
        personalDataAuthToken: input.personalDataAuthToken,
        customerEmail: input.customerEmail,
      });
    } catch (error) {
      this.logger.warn(`Payment ${pending.id} could not be created at the provider: ${messageOf(error)}`);
      return err('GATEWAY_UNAVAILABLE');
    }

    return this.settle(pending.id, result);
  }

  getAcceptance() {
    return this.gateway.getAcceptance();
  }

  async pollPendingPayments(): Promise<void> {
    const payments = await this.dataSource.getRepository(PaymentTransaction).find({ where: { status: PaymentStatus.PENDING } });
    for (const payment of payments) {
      if (!payment.providerReference) continue;
      try {
        const result = await this.gateway.getStatus(payment.providerReference);
        if (result.status === 'PENDING') continue;
        const settled = await this.settle(payment.id, result);
        if (!settled.ok) this.logger.warn(`Payment ${payment.id} could not be settled: ${settled.error}`);
      } catch (error) {
        this.logger.warn(`Polling payment ${payment.id} failed, retrying on the next run: ${messageOf(error)}`);
      }
    }
  }

  /**
   * Records the provider result and, once it is final, confirms or releases the reserved stock.
   * Idempotent: a payment that already left PENDING is returned unchanged.
   */
  private settle(paymentId: string, result: PaymentResult): Promise<Result<PaymentSummary, PaymentError>> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(PaymentTransaction, { where: { id: paymentId }, lock: LOCK });
      if (!payment) return err('PENDING_PAYMENT_NOT_FOUND');
      const sale = await manager.findOne(Sale, { where: { id: payment.saleId }, lock: LOCK });
      if (!sale) return err('RESERVATION_NOT_ACTIVE');
      if (payment.status !== PaymentStatus.PENDING) return ok(toSummary(sale, payment));

      payment.status = STATUS_BY_OUTCOME[result.status];
      payment.provider = result.provider;
      payment.providerReference = result.providerReference;
      payment.failureReason = result.failureReason;
      await manager.save(payment);
      if (payment.status === PaymentStatus.PENDING) return ok(toSummary(sale, payment));

      const reservation = await manager.findOne(InventoryReservation, { where: { saleId: sale.id, status: ReservationStatus.ACTIVE }, lock: LOCK });
      if (!reservation) return err('RESERVATION_NOT_ACTIVE');
      const product = await manager.findOne(Product, { where: { id: reservation.productId }, lock: LOCK });
      if (!product || product.stockReserved < reservation.quantity) {
        // Broken invariant, not a business outcome: throw so the whole transaction rolls back.
        throw new Error(`Reserved stock is inconsistent for sale ${sale.id}`);
      }

      product.stockReserved -= reservation.quantity;
      if (payment.status === PaymentStatus.APPROVED) {
        reservation.status = ReservationStatus.CONFIRMED;
        reservation.confirmedAt = new Date();
        sale.status = SaleStatus.APPROVED;
        await manager.update(Delivery, { saleId: sale.id }, { status: DeliveryStatus.READY });
      } else {
        product.stockAvailable += reservation.quantity;
        reservation.status = ReservationStatus.RELEASED;
        reservation.releasedAt = new Date();
        sale.status = payment.status === PaymentStatus.DECLINED ? SaleStatus.DECLINED : SaleStatus.CANCELLED;
      }
      await manager.save(product);
      await manager.save(reservation);
      await manager.save(sale);
      return ok(toSummary(sale, payment));
    });
  }
}

function toSummary(sale: Sale, payment: PaymentTransaction): PaymentSummary {
  return { saleId: sale.id, saleStatus: sale.status, paymentStatus: payment.status, providerReference: payment.providerReference };
}

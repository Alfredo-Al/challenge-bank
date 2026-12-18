import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { err, ok, type Result } from '../common/result.js';
import { Customer, Delivery, DeliveryStatus, InventoryReservation, PaymentStatus, PaymentTransaction, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';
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

/** Either the payment is ours to send now, or it was already sent/settled and only its state is returned. */
type Claim = { send: true; payment: PaymentTransaction; customerEmail: string } | { send: false; summary: PaymentSummary };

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
    const claim = await this.claim(input.saleId);
    if (!claim.ok) return claim;
    if (!claim.value.send) return ok(claim.value.summary);
    const { payment, customerEmail } = claim.value;

    let result: PaymentResult;
    try {
      result = await this.gateway.process({
        amountCop: Number(payment.amountCop),
        reference: payment.idempotencyKey,
        customerEmail,
        providerCardToken: input.providerCardToken,
        acceptanceToken: input.acceptanceToken,
        personalDataAuthToken: input.personalDataAuthToken,
      });
    } catch (error) {
      this.logger.warn(`Payment ${payment.id} could not be created at the provider: ${messageOf(error)}`);
      // Let the customer retry. A retry reuses the same reference, which the provider accepts only once.
      await this.dataSource.getRepository(PaymentTransaction).update({ id: payment.id, status: PaymentStatus.PENDING, providerReference: IsNull() }, { submittedAt: null });
      return err('GATEWAY_UNAVAILABLE');
    }

    return this.settle(payment.id, result);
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
   * Marks the payment as sent before calling the provider, under a row lock, so a double click charges once
   * and the expiry job never releases stock for a payment in flight. Fails if the reservation already expired.
   */
  private claim(saleId: string): Promise<Result<Claim, PaymentError>> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(PaymentTransaction, { where: { saleId }, lock: LOCK });
      const sale = payment && (await manager.findOne(Sale, { where: { id: saleId } }));
      if (!payment || !sale) return err('PENDING_PAYMENT_NOT_FOUND');
      if (payment.status !== PaymentStatus.PENDING || payment.submittedAt) return ok({ send: false, summary: toSummary(sale, payment) });

      const reservation = await manager.findOne(InventoryReservation, { where: { saleId, status: ReservationStatus.ACTIVE }, lock: LOCK });
      if (!reservation || reservation.expiresAt <= new Date()) return err('RESERVATION_NOT_ACTIVE');
      const customer = await manager.findOneOrFail(Customer, { where: { id: sale.customerId } });

      payment.submittedAt = new Date();
      await manager.save(payment);
      return ok({ send: true, payment, customerEmail: customer.email });
    });
  }

  /**
   * Records the provider result and, once it is final, confirms or releases the reserved stock.
   * Idempotent: a payment that already left PENDING is returned unchanged.
   */
  private settle(paymentId: string, result: PaymentResult): Promise<Result<PaymentSummary, PaymentError>> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(PaymentTransaction, { where: { id: paymentId }, lock: LOCK });
      const sale = payment && (await manager.findOne(Sale, { where: { id: payment.saleId }, lock: LOCK }));
      if (!payment || !sale) return err('PENDING_PAYMENT_NOT_FOUND');
      if (payment.status !== PaymentStatus.PENDING) return ok(toSummary(sale, payment));

      payment.status = STATUS_BY_OUTCOME[result.status];
      payment.providerReference = result.providerReference;
      payment.failureReason = result.failureReason;
      await manager.save(payment);
      if (payment.status === PaymentStatus.PENDING) return ok(toSummary(sale, payment));

      // A submitted payment keeps its reservation active (the expiry job skips it), so a missing
      // reservation or reserved stock here is data corruption: throw so the whole transaction rolls back.
      const reservation = await manager.findOne(InventoryReservation, { where: { saleId: sale.id, status: ReservationStatus.ACTIVE }, lock: LOCK });
      const product = reservation && (await manager.findOne(Product, { where: { id: reservation.productId }, lock: LOCK }));
      if (!reservation || !product || product.stockReserved < reservation.quantity) {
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

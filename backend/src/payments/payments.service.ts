import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Delivery, DeliveryStatus, InventoryReservation, PaymentStatus, PaymentTransaction, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';
import { PAYMENT_GATEWAY } from './application/payment-gateway.port.js';
import type { PaymentGateway } from './application/payment-gateway.port.js';
import { ProcessPaymentDto } from './dto/process-payment.dto.js';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async process(input: ProcessPaymentDto) {
    const pending = await this.dataSource.getRepository(PaymentTransaction).findOne({ where: { saleId: input.saleId, status: PaymentStatus.PENDING } });
    if (!pending) throw new NotFoundException('Pending payment not found');
    const result = await this.gateway.process({
      amountCop: Number(pending.amountCop),
      idempotencyKey: pending.idempotencyKey,
      outcome: input.outcome,
      providerCardToken: input.providerCardToken,
      acceptanceToken: input.acceptanceToken,
      personalDataAuthToken: input.personalDataAuthToken,
      customerEmail: input.customerEmail,
    });

    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(PaymentTransaction, { where: { id: pending.id }, lock: { mode: 'pessimistic_write' } });
      if (!payment) throw new NotFoundException('Payment not found');
      if (payment.status !== PaymentStatus.PENDING) return payment;
      const sale = await manager.findOne(Sale, { where: { id: input.saleId }, lock: { mode: 'pessimistic_write' } });
      const reservation = await manager.findOne(InventoryReservation, { where: { saleId: input.saleId, status: ReservationStatus.ACTIVE }, lock: { mode: 'pessimistic_write' } });
      if (!sale || !reservation) throw new ConflictException('Sale reservation is not active');

      payment.status = result.status === 'APPROVED' ? PaymentStatus.APPROVED : result.status === 'DECLINED' ? PaymentStatus.DECLINED : result.status === 'ERROR' ? PaymentStatus.ERROR : PaymentStatus.PENDING;
      payment.provider = result.provider;
      payment.providerReference = result.providerReference;
      payment.failureReason = result.failureReason;
      await manager.save(payment);

      if (result.status === 'APPROVED') {
        const product = await manager.findOne(Product, { where: { id: reservation.productId }, lock: { mode: 'pessimistic_write' } });
        if (!product) throw new NotFoundException('Reserved product not found');
        if (product.stockReserved < reservation.quantity) {
          throw new ConflictException('Reserved stock is inconsistent');
        }
        product.stockReserved -= reservation.quantity;
        await manager.save(product);
        reservation.status = ReservationStatus.CONFIRMED;
        reservation.confirmedAt = new Date();
        sale.status = SaleStatus.APPROVED;
        await manager.update(Delivery, { saleId: sale.id }, { status: DeliveryStatus.READY });
      } else if (result.status === 'DECLINED' || result.status === 'ERROR') {
        const product = await manager.findOne(Product, { where: { id: reservation.productId }, lock: { mode: 'pessimistic_write' } });
        if (!product) throw new NotFoundException('Reserved product not found');
        product.stockAvailable += reservation.quantity;
        product.stockReserved -= reservation.quantity;
        await manager.save(product);
        reservation.status = result.status === 'DECLINED' ? ReservationStatus.RELEASED : ReservationStatus.RELEASED;
        reservation.releasedAt = new Date();
        sale.status = result.status === 'DECLINED' ? SaleStatus.DECLINED : SaleStatus.CANCELLED;
      }

      await manager.save(reservation);
      await manager.save(sale);
      return { saleId: sale.id, saleStatus: sale.status, paymentStatus: payment.status, providerReference: payment.providerReference };
    });
  }

  getAcceptance() {
    return this.gateway.getAcceptance();
  }

  async pollPendingPayments() {
    const payments = await this.dataSource.getRepository(PaymentTransaction).find({ where: { status: PaymentStatus.PENDING } });
    for (const payment of payments) {
      if (!payment.providerReference) continue;
      try {
        const result = await this.gateway.getStatus(payment.providerReference);
        if (result.status !== 'PENDING') await this.applyResult(payment.id, result);
      } catch {
        // Provider errors are retried on the next scheduled run.
      }
    }
  }

  private async applyResult(paymentId: string, result: { status: string; provider: string; providerReference: string | null; failureReason: string | null }) {
    await this.dataSource.transaction(async (manager) => {
      const locked = await manager.findOne(PaymentTransaction, { where: { id: paymentId }, lock: { mode: 'pessimistic_write' } });
      if (!locked || locked.status === PaymentStatus.APPROVED || locked.status === PaymentStatus.DECLINED || locked.status === PaymentStatus.ERROR) return;
      const status = result.status === 'APPROVED' ? PaymentStatus.APPROVED : result.status === 'DECLINED' ? PaymentStatus.DECLINED : result.status === 'ERROR' ? PaymentStatus.ERROR : PaymentStatus.PENDING;
      if (status === PaymentStatus.PENDING) return;
      locked.status = status;
      locked.provider = result.provider;
      locked.providerReference = result.providerReference;
      locked.failureReason = result.failureReason;
      await manager.save(locked);
      const sale = await manager.findOne(Sale, { where: { id: locked.saleId }, lock: { mode: 'pessimistic_write' } });
      const reservation = await manager.findOne(InventoryReservation, { where: { saleId: locked.saleId, status: ReservationStatus.ACTIVE }, lock: { mode: 'pessimistic_write' } });
      if (!sale || !reservation) return;
      if (status === PaymentStatus.APPROVED) {
        const product = await manager.findOne(Product, { where: { id: reservation.productId }, lock: { mode: 'pessimistic_write' } });
        if (!product || product.stockReserved < reservation.quantity) throw new ConflictException('Reserved stock is inconsistent');
        product.stockReserved -= reservation.quantity;
        reservation.status = ReservationStatus.CONFIRMED;
        reservation.confirmedAt = new Date();
        sale.status = SaleStatus.APPROVED;
        await manager.update(Delivery, { saleId: sale.id }, { status: DeliveryStatus.READY });
        await manager.save(product);
      } else {
        const product = await manager.findOne(Product, { where: { id: reservation.productId }, lock: { mode: 'pessimistic_write' } });
        if (!product || product.stockReserved < reservation.quantity) throw new ConflictException('Reserved stock is inconsistent');
        product.stockReserved -= reservation.quantity;
        product.stockAvailable += reservation.quantity;
        reservation.status = ReservationStatus.RELEASED;
        reservation.releasedAt = new Date();
        sale.status = status === PaymentStatus.DECLINED ? SaleStatus.DECLINED : SaleStatus.CANCELLED;
        await manager.save(product);
      }
      await manager.save(reservation);
      await manager.save(sale);
    });
  }
}

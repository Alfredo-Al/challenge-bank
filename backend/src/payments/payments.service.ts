import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
import { InventoryReservation, PaymentStatus, PaymentTransaction, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';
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
      wompiToken: input.wompiToken,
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

      payment.status = result.status === 'APPROVED' ? PaymentStatus.APPROVED : result.status === 'DECLINED' ? PaymentStatus.DECLINED : result.status === 'ERROR' ? PaymentStatus.ERROR : PaymentStatus.UNKNOWN;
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

  async handleWebhook(event: Record<string, any>) {
    if (event.environment !== 'test' || event.event !== 'transaction.updated' || !this.isValidWebhook(event)) {
      throw new ConflictException('Invalid Wompi webhook');
    }
    const transaction = event.data?.transaction;
    const payment = await this.dataSource.getRepository(PaymentTransaction).findOne({ where: { providerReference: transaction?.id } });
    if (!payment || payment.status !== PaymentStatus.UNKNOWN && payment.status !== PaymentStatus.PENDING) return { received: true };
    const status = transaction.status === 'APPROVED' ? PaymentStatus.APPROVED : transaction.status === 'DECLINED' ? PaymentStatus.DECLINED : transaction.status === 'ERROR' ? PaymentStatus.ERROR : PaymentStatus.UNKNOWN;
    await this.dataSource.transaction(async (manager) => {
      const locked = await manager.findOne(PaymentTransaction, { where: { id: payment.id }, lock: { mode: 'pessimistic_write' } });
      if (!locked || locked.status === PaymentStatus.APPROVED || locked.status === PaymentStatus.DECLINED || locked.status === PaymentStatus.ERROR) return;
      locked.status = status;
      await manager.save(locked);
      if (status === PaymentStatus.UNKNOWN) return;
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
    return { received: true };
  }

  private isValidWebhook(event: Record<string, any>) {
    const signature = event.signature;
    if (!signature?.checksum || !Array.isArray(signature.properties) || !process.env.WOMPI_EVENTS_SECRET) return false;
    const values = signature.properties.map((property: string) => property.split('.').reduce((value: any, key: string) => value?.[key], event.data?.transaction));
    const source = `${values.join('')}${event.timestamp}${process.env.WOMPI_EVENTS_SECRET}`;
    const expected = createHash('sha256').update(source).digest('hex').toUpperCase();
    const actual = String(signature.checksum).toUpperCase();
    return expected.length === actual.length && timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  }
}

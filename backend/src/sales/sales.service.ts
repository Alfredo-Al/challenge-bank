import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BusinessParameter, BusinessParameterKey, Customer } from '../database/entities/index.js';
import { Delivery } from '../database/entities/delivery.entity.js';
import { InventoryReservation } from '../database/entities/inventory-reservation.entity.js';
import { Product } from '../database/entities/product.entity.js';
import { SaleItem } from '../database/entities/sale-item.entity.js';
import { Sale } from '../database/entities/sale.entity.js';
import { PaymentProvider, PaymentStatus, SaleStatus, ReservationStatus } from '../database/entities/enums.js';
import { PaymentTransaction } from '../database/entities/payment-transaction.entity.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';

export interface SaleSummary {
  saleId: string;
  status: SaleStatus;
  productName: string;
  unitPriceCop: number;
  quantity: number;
  subtotalCop: number;
  baseFeeCop: number;
  deliveryFeeCop: number;
  totalCop: number;
  reservationExpiresAt: Date;
}

function toSummary(sale: Sale, item: SaleItem): SaleSummary {
  return {
    saleId: sale.id,
    status: sale.status,
    productName: item.productName,
    unitPriceCop: Number(item.unitPriceCop),
    quantity: item.quantity,
    subtotalCop: Number(item.subtotalCop),
    baseFeeCop: Number(sale.baseFeeCop),
    deliveryFeeCop: Number(sale.deliveryFeeCop),
    totalCop: Number(sale.totalCop),
    reservationExpiresAt: sale.reservationExpiresAt,
  };
}

@Injectable()
export class SalesService {
  constructor(private readonly dataSource: DataSource) {}

  /** Reserves the stock and opens a PENDING sale. Replaying the same idempotency key returns the same sale. */
  async create(input: CreateSaleDto): Promise<SaleSummary> {
    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(Sale, { where: { idempotencyKey: input.idempotencyKey } });
      if (existing) {
        const item = await manager.findOneOrFail(SaleItem, { where: { saleId: existing.id } });
        const samePurchase = existing.customerId === input.customerId && item.productId === input.productId && item.quantity === input.quantity;
        if (!samePurchase) throw new ConflictException('This checkout already belongs to a different purchase');
        return toSummary(existing, item);
      }

      const customer = await manager.findOne(Customer, { where: { id: input.customerId } });
      if (!customer) throw new NotFoundException('Customer not found');

      const product = await manager
        .createQueryBuilder(Product, 'product')
        .setLock('pessimistic_write')
        .where('product.id = :id AND product.is_active = true', { id: input.productId })
        .getOne();
      if (!product) throw new NotFoundException('Product not found');
      if (product.stockAvailable < input.quantity) throw new ConflictException('Insufficient stock');

      const parameters = await manager.find(BusinessParameter, { where: { isActive: true } });
      const values = new Map(parameters.map((parameter) => [parameter.key, Number(parameter.integerValue)]));
      const baseFeeCop = values.get(BusinessParameterKey.BASE_FEE_COP);
      const deliveryFeeCop = values.get(BusinessParameterKey.DELIVERY_FEE_COP);
      const reservationMinutes = values.get(BusinessParameterKey.RESERVATION_MINUTES);
      if (baseFeeCop === undefined || deliveryFeeCop === undefined || reservationMinutes === undefined) {
        throw new ConflictException('Business pricing parameters are not configured');
      }

      const subtotalCop = Number(product.priceCop) * input.quantity;
      const totalCop = subtotalCop + baseFeeCop + deliveryFeeCop;
      const reservationExpiresAt = new Date(Date.now() + reservationMinutes * 60_000);

      product.stockAvailable -= input.quantity;
      product.stockReserved += input.quantity;
      await manager.save(product);

      const sale = await manager.save(Sale, manager.create(Sale, {
        customerId: customer.id,
        status: SaleStatus.PENDING,
        baseFeeCop: String(baseFeeCop),
        deliveryFeeCop: String(deliveryFeeCop),
        totalCop: String(totalCop),
        idempotencyKey: input.idempotencyKey,
        reservationExpiresAt,
      }));

      const item = await manager.save(SaleItem, manager.create(SaleItem, {
        saleId: sale.id,
        productId: product.id,
        productName: product.name,
        unitPriceCop: product.priceCop,
        quantity: input.quantity,
        subtotalCop: String(subtotalCop),
      }));
      await manager.save(Delivery, manager.create(Delivery, {
        saleId: sale.id,
        recipientName: input.recipientName,
        recipientPhone: input.recipientPhone,
        address: input.address,
        city: input.city,
        additionalInformation: input.additionalInformation ?? null,
      }));
      await manager.save(InventoryReservation, manager.create(InventoryReservation, {
        saleId: sale.id,
        productId: product.id,
        quantity: input.quantity,
        status: ReservationStatus.ACTIVE,
        expiresAt: reservationExpiresAt,
        releasedAt: null,
        confirmedAt: null,
      }));
      await manager.save(PaymentTransaction, manager.create(PaymentTransaction, {
        saleId: sale.id,
        provider: PaymentProvider.EXTERNAL,
        providerReference: null,
        status: PaymentStatus.PENDING,
        amountCop: String(totalCop),
        idempotencyKey: `${input.idempotencyKey}:payment`,
        failureReason: null,
      }));

      return toSummary(sale, item);
    });
  }

  async findStatus(id: string) {
    const sale = await this.dataSource.getRepository(Sale).findOne({ where: { id } });
    if (!sale) throw new NotFoundException('Sale not found');
    const [item, payment, reservation] = await Promise.all([
      this.dataSource.getRepository(SaleItem).findOne({ where: { saleId: id } }),
      this.dataSource.getRepository(PaymentTransaction).findOne({ where: { saleId: id }, order: { createdAt: 'DESC' } }),
      this.dataSource.getRepository(InventoryReservation).findOne({ where: { saleId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { saleId: sale.id, status: sale.status, paymentStatus: payment?.status ?? null, providerReference: payment?.providerReference ?? null, reservationStatus: reservation?.status ?? null, productName: item?.productName ?? null, quantity: item?.quantity ?? null, totalCop: Number(sale.totalCop), createdAt: sale.createdAt };
  }
}

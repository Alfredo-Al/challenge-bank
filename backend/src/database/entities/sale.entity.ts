import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { SaleStatus } from './enums.js';

@Entity('sales')
export class Sale {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'customer_id', type: 'uuid' }) customerId!: string;
  @Index()
  @Column({ type: 'varchar', length: 20, default: SaleStatus.PENDING }) status!: SaleStatus;
  @Column({ name: 'base_fee_cop', type: 'bigint' }) baseFeeCop!: string;
  @Column({ name: 'delivery_fee_cop', type: 'bigint' }) deliveryFeeCop!: string;
  @Column({ name: 'total_cop', type: 'bigint' }) totalCop!: string;
  @Index({ unique: true })
  @Column({ name: 'idempotency_key', length: 160 }) idempotencyKey!: string;
  @Column({ name: 'reservation_expires_at', type: 'timestamptz' }) reservationExpiresAt!: Date;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) updatedAt!: Date;
}

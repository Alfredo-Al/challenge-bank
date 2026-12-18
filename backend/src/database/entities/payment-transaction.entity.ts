import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { PaymentStatus } from './enums.js';

@Entity('payment_transactions')
export class PaymentTransaction {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'sale_id', type: 'uuid' }) saleId!: string;
  @Column({ length: 40 }) provider!: string;
  @Column({ name: 'provider_reference', type: 'varchar', length: 160, nullable: true }) providerReference!: string | null;
  @Index()
  @Column({ type: 'varchar', length: 20, default: PaymentStatus.PENDING }) status!: PaymentStatus;
  @Column({ name: 'amount_cop', type: 'bigint' }) amountCop!: string;
  @Index({ unique: true })
  @Column({ name: 'idempotency_key', length: 160 }) idempotencyKey!: string;
  @Column({ name: 'failure_reason', type: 'text', nullable: true }) failureReason!: string | null;
  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true }) submittedAt!: Date | null;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) updatedAt!: Date;
}

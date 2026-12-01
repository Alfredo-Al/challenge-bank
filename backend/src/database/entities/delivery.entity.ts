import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { DeliveryStatus } from './enums.js';

@Entity('deliveries')
export class Delivery {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index({ unique: true })
  @Column({ name: 'sale_id', type: 'uuid' }) saleId!: string;
  @Column({ name: 'recipient_name', length: 160 }) recipientName!: string;
  @Column({ name: 'recipient_phone', length: 40 }) recipientPhone!: string;
  @Column({ length: 320 }) address!: string;
  @Column({ length: 120 }) city!: string;
  @Column({ name: 'additional_information', type: 'text', nullable: true }) additionalInformation!: string | null;
  @Column({ type: 'varchar', length: 20, default: DeliveryStatus.PENDING }) status!: DeliveryStatus;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) updatedAt!: Date;
}

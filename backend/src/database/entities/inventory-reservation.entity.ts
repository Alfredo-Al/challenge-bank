import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ReservationStatus } from './enums.js';

@Entity('inventory_reservations')
export class InventoryReservation {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'sale_id', type: 'uuid' }) saleId!: string;
  @Index()
  @Column({ name: 'product_id', type: 'uuid' }) productId!: string;
  @Column('integer') quantity!: number;
  @Index()
  @Column({ type: 'varchar', length: 20, default: ReservationStatus.ACTIVE }) status!: ReservationStatus;
  @Index()
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt!: Date;
  @Column({ name: 'released_at', type: 'timestamptz', nullable: true }) releasedAt!: Date | null;
  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true }) confirmedAt!: Date | null;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) updatedAt!: Date;
}

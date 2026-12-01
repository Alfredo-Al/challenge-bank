import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ length: 160 }) name!: string;
  @Column('text') description!: string;
  @Column({ name: 'price_cop', type: 'bigint' }) priceCop!: string;
  @Column({ name: 'stock_available', type: 'integer', default: 0 }) stockAvailable!: number;
  @Column({ name: 'stock_reserved', type: 'integer', default: 0 }) stockReserved!: number;
  @Index()
  @Column({ name: 'is_active', default: true }) isActive!: boolean;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) updatedAt!: Date;
}

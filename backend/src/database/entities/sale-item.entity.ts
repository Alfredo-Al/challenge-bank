import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('sale_items')
export class SaleItem {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'sale_id', type: 'uuid' }) saleId!: string;
  @Index()
  @Column({ name: 'product_id', type: 'uuid' }) productId!: string;
  @Column({ name: 'product_name', length: 160 }) productName!: string;
  @Column({ name: 'unit_price_cop', type: 'bigint' }) unitPriceCop!: string;
  @Column('integer') quantity!: number;
  @Column({ name: 'subtotal_cop', type: 'bigint' }) subtotalCop!: string;
}

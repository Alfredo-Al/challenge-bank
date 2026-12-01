import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('business_parameters')
export class BusinessParameter {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index({ unique: true })
  @Column({ length: 100 }) key!: string;
  @Column({ name: 'integer_value', type: 'bigint' }) integerValue!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) description!: string | null;
  @Column({ name: 'is_active', default: true }) isActive!: boolean;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) updatedAt!: Date;
}

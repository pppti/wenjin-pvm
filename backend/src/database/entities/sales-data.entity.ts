import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('sales_data')
@Index(['platformId', 'month'])
export class SalesData {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'upload_id', type: 'bigint', unsigned: true, nullable: true })
  uploadId: number | null;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true })
  productId: number | null;

  @Column({ length: 7 })
  month: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  week: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  refund: number;

  @Column({ name: 'net_revenue', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  netRevenue: number;

  @Column({ type: 'int', default: 0 })
  orders: number;

  @Column({ name: 'avg_order_value', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  avgOrderValue: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

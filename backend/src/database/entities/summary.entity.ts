import { Column, Entity, Index, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('summaries')
@Unique(['platformId', 'dimension', 'period'])
@Index(['period'])
export class Summary {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 16, comment: 'week/month' })
  dimension: string;

  @Column({ length: 16, comment: 'YYYY-MM 或 YYYY-Www' })
  period: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  refund: number;

  @Column({ name: 'net_revenue', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  netRevenue: number;

  @Column({ name: 'ad_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  adCost: number;

  @Column({ name: 'logistics_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  logisticsCost: number;

  @Column({ name: 'other_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  otherCost: number;

  @Column({ name: 'salary_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  salaryCost: number;

  @Column({ name: 'gross_profit', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  grossProfit: number;

  @Column({ name: 'net_profit', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  netProfit: number;

  @Column({ name: 'gross_margin', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  grossMargin: number;

  @Column({ name: 'net_margin', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  netMargin: number;

  @UpdateDateColumn({ name: 'computed_at' })
  computedAt: Date;
}

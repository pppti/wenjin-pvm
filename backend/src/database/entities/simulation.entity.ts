import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('simulations')
export class Simulation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 128 })
  name: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'rule_id', type: 'bigint', unsigned: true, nullable: true })
  ruleId: number | null;

  @Column({ name: 'rule_snapshot', type: 'json', nullable: true })
  ruleSnapshot: Record<string, any> | null;

  @Column({ name: 'total_revenue', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  totalRevenue: number;

  @Column({ name: 'total_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  totalCost: number;

  @Column({ name: 'total_gross_profit', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  totalGrossProfit: number;

  @Column({ name: 'total_gross_margin', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  totalGrossMargin: number;

  @Column({ length: 16, default: 'normal' })
  alertLevel: string;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

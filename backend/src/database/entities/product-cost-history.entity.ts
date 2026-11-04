import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 产品成本历史：按生效日期维护单位成本，月度利润使用订单发生时有效的成本，
 * 不能用今天的成本回算历史月份。
 */
@Entity('product_cost_history')
@Index(['productId', 'effectiveFrom'])
export class ProductCostHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true })
  productId: number;

  @Column({ name: 'unit_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单位产品成本' })
  unitCost: number;

  @Column({ name: 'packing_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '包材成本' })
  packingCost: number;

  @Column({ name: 'effective_from', type: 'varchar', length: 10, nullable: true, comment: '生效日期 YYYY-MM-DD' })
  effectiveFrom: string | null;

  @Column({ name: 'effective_to', type: 'varchar', length: 10, nullable: true, comment: '失效日期' })
  effectiveTo: string | null;

  @Column({ type: 'tinyint', default: 1 })
  enabled: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

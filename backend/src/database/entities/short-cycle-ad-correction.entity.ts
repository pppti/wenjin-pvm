import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 短周期经营快报投流「修正单」（第二十八轮 §3.2）：
 * 文件导入的短周期投流原始记录只读，调整时建立修正单（覆盖产品归属/金额），原始记录不变。
 * 手工录入的费用直接编辑；文件导入的费用通过修正单调整。汇总只统计最新有效版本。
 */
@Entity('short_cycle_ad_corrections')
@Index(['adCostId'])
@Index(['periodStart', 'periodEnd'])
export class ShortCycleAdCorrection {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'ad_cost_id', type: 'bigint', unsigned: true, comment: '被修正的原始投流记录' })
  adCostId: number;

  @Column({ name: 'period_start', length: 10 })
  periodStart: string;

  @Column({ name: 'period_end', length: 10 })
  periodEnd: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: '有效平台' })
  platformId: number | null;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: '有效产品大类' })
  productId: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '有效金额' })
  amount: number;

  @Column({ name: 'before_json', type: 'text', nullable: true, comment: '修改前快照 JSON' })
  beforeJson: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true, comment: '修正原因' })
  reason: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注' })
  note: string | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

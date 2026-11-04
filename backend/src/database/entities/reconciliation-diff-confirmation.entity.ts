import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 销售对账「跨期金额差异」逐单确认记录：仅接受并解释差异，不修改 ERP/平台原始金额。
 * 一条 = (月份, 平台, 标准化外部订单号) 的一笔金额差异确认。
 */
@Entity('reconciliation_diff_confirmations')
@Index(['month', 'platformId'])
@Index(['month', 'platformId', 'externalOrderNo'], { unique: true })
export class ReconciliationDiffConfirmation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 7, comment: '月份 YYYY-MM' })
  month: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'external_order_no', type: 'varchar', length: 64, comment: '标准化外部订单号' })
  externalOrderNo: string;

  @Column({ name: 'diff_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: 'ERP 实收 − 平台结算' })
  diffAmount: number;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '确认原因（平台优惠券/退款跨期/平台调账/ERP口径/拆单合并/其他）' })
  reason: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注' })
  note: string | null;

  @Column({ name: 'confirmed_by', type: 'bigint', unsigned: true, nullable: true })
  confirmedBy: number | null;

  @Column({ name: 'confirmed_at', type: 'datetime', nullable: true })
  confirmedAt: Date | null;

  @Column({ name: 'rule_version', type: 'int', nullable: true, comment: '匹配/分类规则版本' })
  ruleVersion: number | null;

  @Column({ name: 'source_batch', type: 'varchar', length: 128, nullable: true, comment: '来源批次（ERP/平台）' })
  sourceBatch: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

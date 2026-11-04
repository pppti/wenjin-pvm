import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 销售对账：平台账单 vs 聚水潭 ERP 按月核对销售额/退款额。
 * 未确认（pending）的平台不进入最终经营数据；确认后正式值 = confirmedRevenue - confirmedRefund。
 */
@Entity('sales_reconciliations')
@Unique(['platformId', 'month'])
@Index(['month'])
export class SalesReconciliation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 7 })
  month: string;

  @Column({ name: 'erp_revenue', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '聚水潭 ERP 销售额' })
  erpRevenue: number;

  @Column({ name: 'erp_refund', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '聚水潭 ERP 退款额' })
  erpRefund: number;

  @Column({ name: 'erp_orders', type: 'int', default: 0, comment: '聚水潭订单数（去重）' })
  erpOrders: number;

  @Column({ name: 'bill_revenue', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '平台账单销售额' })
  billRevenue: number;

  @Column({ name: 'bill_refund', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '平台账单退款额' })
  billRefund: number;

  @Column({ name: 'bill_orders', type: 'int', default: 0, comment: '平台账单订单数' })
  billOrders: number;

  @Column({ name: 'confirmed_revenue', type: 'decimal', precision: 18, scale: 2, nullable: true, transformer: new ColumnNumericTransformer(), comment: '确认后的销售金额' })
  confirmedRevenue: number | null;

  @Column({ name: 'confirmed_refund', type: 'decimal', precision: 18, scale: 2, nullable: true, transformer: new ColumnNumericTransformer(), comment: '确认后的退款金额' })
  confirmedRefund: number | null;

  @Column({ length: 16, default: 'pending', comment: 'pending/confirmed' })
  status: string;

  @Column({ name: 'adjust_reason', type: 'text', nullable: true, comment: '差异原因' })
  adjustReason: string | null;

  @Column({ name: 'adjust_log', type: 'text', nullable: true, comment: '差异明细 JSON' })
  adjustLog: string | null;

  @Column({ name: 'adjusted_by', type: 'bigint', unsigned: true, nullable: true })
  adjustedBy: number | null;

  @Column({ name: 'adjusted_at', type: 'datetime', nullable: true })
  adjustedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

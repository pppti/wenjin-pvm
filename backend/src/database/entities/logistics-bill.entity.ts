import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 云仓物流账单批次：保存账单汇总页（Sheet3）的控制金额，用于与明细分摊对账。
 * 明细行存 erp_orders（platform_id=null 的「其他」行标记 pending=1 进入待确认）。
 * 分摊口径：单行云仓快递补差 = 快递价格 − 单号费用单价；单行云仓费用 = 快递补差 + 操作费。
 * 拦截整理入库费默认作为「公共物流」暂不摊到平台，可后续在待确认中再分配。
 */
@Entity('logistics_bills')
@Index(['batchId'])
@Index(['month'])
export class LogisticsBill {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true })
  batchId: number;

  @Column({ length: 7, comment: '账单月份 YYYY-MM' })
  month: string;

  @Column({ name: 'total_orders', type: 'int', default: 0, comment: '总单量' })
  totalOrders: number;

  @Column({ name: 'express_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '明细快递价格合计' })
  expressFee: number;

  @Column({ name: 'order_no_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单号费用（总单量 × 单价）' })
  orderNoFee: number;

  @Column({ name: 'express_payable', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '快递费应付 = 快递费 − 单号费用' })
  expressPayable: number;

  @Column({ name: 'operation_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '操作费合计' })
  operationFee: number;

  @Column({ name: 'intercept_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '拦截整理入库费用' })
  interceptFee: number;

  @Column({ name: 'actual_payable', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '账单实际应付（控制金额）' })
  actualPayable: number;

  @Column({ name: 'unit_fee', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '单号费用单价 = 单号费用 ÷ 总单量' })
  unitFee: number;

  @Column({ name: 'allocated_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '系统分摊后合计（平台补差+操作费 + 拦截费）' })
  allocatedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '对账差额 = 分摊后合计 − 实际应付' })
  diff: number;

  @Column({ length: 16, default: 'pending', comment: 'pending/reconciled' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 短周期经营快报：聚水潭订单（独立于月度正式 jst_order_lines）。
 * 唯一键 = 平台 + 标准化外部订单号 + 款号，重复上传时更新而非新增。
 */
@Entity('short_cycle_orders')
@Index(['periodStart', 'periodEnd', 'platformId'])
@Index(['uniqueKey'], { unique: true })
export class ShortCycleOrder {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'period_start', length: 10, comment: '统计开始日期 YYYY-MM-DD' })
  periodStart: string;

  @Column({ name: 'period_end', length: 10, comment: '统计结束日期 YYYY-MM-DD' })
  periodEnd: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'online_order_no', type: 'varchar', length: 128 })
  onlineOrderNo: string;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '原始款号/平台商品ID' })
  sku: string | null;

  @Column({ name: 'product_name', type: 'varchar', length: 255, nullable: true })
  productName: string | null;

  @Column({ type: 'int', default: 0 })
  quantity: number;

  @Column({ name: 'seller_received', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  sellerReceived: number;

  @Column({ name: 'buyer_paid', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  buyerPaid: number;

  @Column({ name: 'product_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  productAmount: number;

  @Column({ name: 'order_refund_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  orderRefundAmount: number;

  @Column({ name: 'order_time', type: 'varchar', length: 32, nullable: true })
  orderTime: string | null;

  @Column({ name: 'unique_key', type: 'varchar', length: 64, comment: '平台+外部订单号+款号 哈希' })
  uniqueKey: string;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ type: 'tinyint', default: 0, comment: '是否已随批次作废（1=已作废不参与计算）' })
  voided: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

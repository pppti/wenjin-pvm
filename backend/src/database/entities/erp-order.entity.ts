import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * ERP 订单商品表：聚水潭 ERP 发货/履约明细。
 * 原始 SKU 拆成基础 SKU + 组合倍数，基础件数用于销量口径。
 */
@Entity('erp_orders')
@Index(['platformId', 'shipMonth'])
@Index(['platformOrderNo'])
export class ErpOrder {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'platform_order_no', type: 'varchar', length: 64, nullable: true, comment: '平台订单号' })
  platformOrderNo: string | null;

  @Column({ name: 'erp_order_no', type: 'varchar', length: 64, nullable: true })
  erpOrderNo: string | null;

  @Column({ name: 'logistics_no', type: 'varchar', length: 64, nullable: true })
  logisticsNo: string | null;

  @Column({ name: 'order_time', type: 'varchar', length: 32, nullable: true })
  orderTime: string | null;

  @Column({ name: 'ship_month', type: 'varchar', length: 7, nullable: true, comment: '发货月份 YYYY-MM' })
  shipMonth: string | null;

  @Column({ name: 'raw_sku', type: 'varchar', length: 64, nullable: true, comment: '原始SKU，如 xrz-01*2' })
  rawSku: string | null;

  @Column({ name: 'base_sku', type: 'varchar', length: 64, nullable: true, comment: '基础SKU，如 xrz-01' })
  baseSku: string | null;

  @Column({ name: 'bundle_multiplier', type: 'int', default: 1, comment: '组合倍数' })
  bundleMultiplier: number;

  @Column({ name: 'product_name', type: 'varchar', length: 128, nullable: true })
  productName: string | null;

  @Column({ name: 'base_quantity', type: 'int', default: 0, comment: '基础件数' })
  baseQuantity: number;

  @Column({ name: 'express_weight', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  expressWeight: number;

  @Column({ name: 'express_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  expressFee: number;

  @Column({ name: 'operation_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  operationFee: number;

  @Column({ name: 'match_status', type: 'varchar', length: 16, default: 'pending', comment: 'pending/matched/unmatched' })
  matchStatus: string;

  @Column({ type: 'tinyint', default: 0, comment: '1=云仓「其他」平台待确认，platform_id 为 null' })
  pending: number;

  @Column({ name: 'source_row_no', type: 'int', nullable: true })
  sourceRowNo: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

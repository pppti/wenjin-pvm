import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 聚水潭订单商品明细（新格式）：
 * 每个订单的每个商品一行。订单级金额（已付金额）会在多商品订单中逐行重复，
 * 订单级统计必须按线上订单号去重；产品收入用行级「卖家实收/买家实付」。
 */
@Entity('jst_order_lines')
@Index(['platformId', 'shipDate'])
@Index(['onlineOrderNo'])
@Index(['sku'])
export class JstOrderLine {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'internal_order_no', type: 'varchar', length: 64, nullable: true })
  internalOrderNo: string | null;

  @Column({ name: 'online_order_no', type: 'varchar', length: 64, nullable: true })
  onlineOrderNo: string | null;

  @Column({ name: 'sub_order_no', type: 'varchar', length: 64, nullable: true })
  subOrderNo: string | null;

  @Column({ name: 'original_online_order_no', type: 'varchar', length: 64, nullable: true })
  originalOnlineOrderNo: string | null;

  @Column({ name: 'order_time', type: 'varchar', length: 32, nullable: true })
  orderTime: string | null;

  @Column({ name: 'ship_date', type: 'varchar', length: 32, nullable: true })
  shipDate: string | null;

  @Column({ name: 'platform_site', type: 'varchar', length: 32, nullable: true })
  platformSite: string | null;

  @Column({ name: 'order_source', type: 'varchar', length: 32, nullable: true })
  orderSource: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '款号（原始SKU，可能是内部编码或平台长数字别名）' })
  sku: string | null;

  @Column({ name: 'product_name', type: 'varchar', length: 255, nullable: true })
  productName: string | null;

  @Column({ type: 'int', default: 0, comment: '数量' })
  quantity: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  unitPrice: number;

  @Column({ name: 'product_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '商品金额（行级）' })
  productAmount: number;

  @Column({ name: 'is_gift', type: 'varchar', length: 16, nullable: true })
  isGift: string | null;

  @Column({ name: 'buyer_paid', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '买家实付（行级）' })
  buyerPaid: number;

  @Column({ name: 'seller_received', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '卖家实收（行级）' })
  sellerReceived: number;

  @Column({ name: 'order_paid_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '已付金额（订单级，多行重复）' })
  orderPaidAmount: number;

  @Column({ name: 'refund_quantity', type: 'int', default: 0, comment: '实退数量' })
  refundQuantity: number;

  @Column({ name: 'order_refund_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '订单退款金额' })
  orderRefundAmount: number;

  @Column({ name: 'order_status', type: 'varchar', length: 32, nullable: true })
  orderStatus: string | null;

  @Column({ name: 'sub_order_status', type: 'varchar', length: 32, nullable: true })
  subOrderStatus: string | null;

  @Column({ name: 'refund_status', type: 'varchar', length: 32, nullable: true, comment: '退款状态：未申请退款/等待退款/成功退款/退款关闭/部分退款成功' })
  refundStatus: string | null;

  @Column({ type: 'tinyint', default: 0, comment: '异常标记 0=正常 1=待确认（数量/金额异常）' })
  anomaly: number;

  @Column({ name: 'unique_key', type: 'varchar', length: 32, nullable: true, comment: '明细唯一键：内部订单号+子订单编号（缺失回退线上订单号+子订单编号+款号）的 sha256 前 32 位' })
  uniqueKey: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

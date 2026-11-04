import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 产品月度经营测算：独立数据域（第二十八轮后新增）。
 * 只使用用户为该模块上传的两类文件（当月聚水潭订单 + 当月各平台投流报表），
 * 与总看板/平台数据/销售对账/短周期完全隔离，互不取数、互不回写。
 */

/** 聚水潭订单批次 */
@Entity('product_monthly_order_batches')
export class ProductMonthlyOrderBatch {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 7 }) month: string;
  @Column({ name: 'file_name', length: 255 }) fileName: string;
  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true }) fileHash: string | null;
  @Column({ name: 'batch_note', type: 'varchar', length: 255, nullable: true }) batchNote: string | null;
  @Column({ name: 'row_count', type: 'int', default: 0 }) rowCount: number;
  @Column({ name: 'uploaded_by', type: 'bigint', unsigned: true, nullable: true }) uploadedBy: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

/** 聚水潭订单明细（独立域） */
@Entity('product_monthly_orders')
@Index(['month', 'platformId'])
@Index(['month', 'productId'])
@Index(['batchId'])
export class ProductMonthlyOrder {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true }) batchId: number | null;
  @Column({ length: 7 }) month: string;
  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true }) platformId: number | null;
  @Column({ name: 'internal_order_no', type: 'varchar', length: 64, nullable: true }) internalOrderNo: string | null;
  @Column({ name: 'online_order_no', type: 'varchar', length: 64, nullable: true }) onlineOrderNo: string | null;
  @Column({ name: 'sub_order_no', type: 'varchar', length: 64, nullable: true }) subOrderNo: string | null;
  @Column({ name: 'order_time', type: 'varchar', length: 32, nullable: true }) orderTime: string | null;
  @Column({ name: 'ship_date', type: 'varchar', length: 32, nullable: true }) shipDate: string | null;
  @Column({ name: 'product_name', type: 'varchar', length: 255, nullable: true }) productName: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) sku: string | null;
  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: '标准产品大类（可被移动修改）' }) productId: number | null;
  @Column({ type: 'int', default: 0 }) quantity: number;
  @Column({ name: 'seller_received', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) sellerReceived: number;
  @Column({ name: 'buyer_paid', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) buyerPaid: number;
  @Column({ name: 'refund_status', type: 'varchar', length: 32, nullable: true }) refundStatus: string | null;
  @Column({ name: 'refund_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) refundAmount: number;
  @Column({ name: 'count_sales', type: 'tinyint', default: 1, comment: '是否计入成交金额' }) countSales: number;
  @Column({ name: 'source_file', type: 'varchar', length: 255, nullable: true }) sourceFile: string | null;
  @Column({ name: 'source_sheet', type: 'varchar', length: 64, nullable: true }) sourceSheet: string | null;
  @Column({ name: 'source_row_no', type: 'int', nullable: true }) sourceRowNo: number | null;
  @Column({ name: 'unique_key', type: 'varchar', length: 32, nullable: true, comment: '明细唯一键：平台+内部订单号+子订单编号（缺失回退线上订单号+子订单编号+款号）sha256 前 32 位' })
  uniqueKey: string | null;
  @Column({ type: 'tinyint', default: 0, comment: '作废 1=不参与计算' }) voided: number;
  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true }) updatedBy: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

/** 投流批次 */
@Entity('product_monthly_ad_batches')
export class ProductMonthlyAdBatch {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 7 }) month: string;
  @Column({ name: 'platform_id', type: 'bigint', unsigned: true }) platformId: number;
  @Column({ name: 'file_name', length: 255 }) fileName: string;
  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true }) fileHash: string | null;
  @Column({ name: 'batch_note', type: 'varchar', length: 255, nullable: true }) batchNote: string | null;
  @Column({ name: 'no_ad', type: 'tinyint', default: 0, comment: '确认当月该平台无投流 1=是' }) noAd: number;
  @Column({ name: 'uploaded_by', type: 'bigint', unsigned: true, nullable: true }) uploadedBy: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

/** 投流费用（独立域，按平台+产品大类，不拆 SKU） */
@Entity('product_monthly_ad_costs')
@Index(['month', 'platformId'])
@Index(['batchId'])
export class ProductMonthlyAdCost {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true }) batchId: number | null;
  @Column({ length: 7 }) month: string;
  @Column({ name: 'platform_id', type: 'bigint', unsigned: true }) platformId: number;
  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true }) productId: number | null;
  @Column({ name: 'product_name', type: 'varchar', length: 255, nullable: true }) productName: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) account: string | null;
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) amount: number;
  @Column({ name: 'sales_amount', type: 'decimal', precision: 18, scale: 2, nullable: true, transformer: new ColumnNumericTransformer(), comment: '投流报表中的产品成交额（交易额），无则回退聚水潭成交额' })
  salesAmount: number | null;
  @Column({ length: 16, default: 'file' }) source: string;
  @Column({ length: 16, default: 'confirmed' }) status: string;
  @Column({ type: 'tinyint', default: 0 }) voided: number;
  @Column({ type: 'varchar', length: 255, nullable: true }) note: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

/** 映射记录（SKU/商品名 → 标准产品，长期复用） */
@Entity('product_monthly_mappings')
@Index(['platformId', 'rawSku'])
export class ProductMonthlyMapping {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true }) platformId: number | null;
  @Column({ name: 'raw_sku', type: 'varchar', length: 64, nullable: true }) rawSku: string | null;
  @Column({ name: 'raw_product_name', type: 'varchar', length: 255, nullable: true }) rawProductName: string | null;
  @Column({ name: 'product_id', type: 'bigint', unsigned: true }) productId: number;
  @Column({ name: 'sku_id', type: 'bigint', unsigned: true, nullable: true }) skuId: number | null;
  @Column({ name: 'confirmed_by', type: 'bigint', unsigned: true, nullable: true }) confirmedBy: number | null;
  @Column({ name: 'confirmed_at', type: 'datetime', nullable: true }) confirmedAt: Date | null;
  @Column({ name: 'rule_version', type: 'int', nullable: true }) ruleVersion: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

/** 修改/调整日志（改前/改后/原因/操作人） */
@Entity('product_monthly_adjustments')
@Index(['month'])
export class ProductMonthlyAdjustment {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 7 }) month: string;
  @Column({ name: 'order_id', type: 'bigint', unsigned: true, nullable: true }) orderId: number | null;
  @Column({ name: 'ad_cost_id', type: 'bigint', unsigned: true, nullable: true }) adCostId: number | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) field: string | null;
  @Column({ name: 'before_value', type: 'varchar', length: 255, nullable: true }) beforeValue: string | null;
  @Column({ name: 'after_value', type: 'varchar', length: 255, nullable: true }) afterValue: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) reason: string | null;
  @Column({ name: 'operator_id', type: 'bigint', unsigned: true, nullable: true }) operatorId: number | null;
  @Column({ name: 'source_batch', type: 'varchar', length: 128, nullable: true }) sourceBatch: string | null;
  @Column({ name: 'source_row_no', type: 'int', nullable: true }) sourceRowNo: number | null;
  @Column({ name: 'rule_version', type: 'int', nullable: true }) ruleVersion: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

/** 结果快照（关账后冻结） */
@Entity('product_monthly_results')
@Index(['month', 'platformId', 'productId'])
export class ProductMonthlyResult {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 7 }) month: string;
  @Column({ name: 'platform_id', type: 'bigint', unsigned: true }) platformId: number;
  @Column({ name: 'product_id', type: 'bigint', unsigned: true }) productId: number;
  @Column({ name: 'order_count', type: 'int', default: 0 }) orderCount: number;
  @Column({ name: 'sales_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) salesAmount: number;
  @Column({ name: 'ad_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) adCost: number;
  @Column({ name: 'ad_sales_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) adSalesAmount: number;
  @Column({ name: 'refund_order_count', type: 'int', default: 0 }) refundOrderCount: number;
  @Column({ name: 'refund_rate', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() }) refundRate: number;
  @Column({ type: 'int', default: 0 }) quantity: number;
  @Column({ name: 'avg_order_value', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() }) avgOrderValue: number;
  @Column({ name: 'ad_rate', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() }) adRate: number;
  @Column({ name: 'ad_effect_note', type: 'varchar', length: 255, nullable: true }) adEffectNote: string | null;
  @Column({ type: 'text', nullable: true }) snapshot: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

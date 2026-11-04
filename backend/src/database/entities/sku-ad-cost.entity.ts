import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 单品投流费用（月度投流文件或人工导入）：
 * 优先明确到 SKU/产品，用于把投流精确分配到单品；无法识别平台/产品的进入待确认（status=pending）。
 * 文件导入的原始记录只读（通过修正单 sku_ad_cost_corrections 调整），手工记录可直接编辑/作废/恢复。
 */
@Entity('sku_ad_costs')
@Index(['month', 'platformId'])
@Index(['skuId'])
export class SkuAdCost {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 7, comment: '月份 YYYY-MM' })
  month: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: '平台，null=待确认' })
  platformId: number | null;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: '产品大类，null=未明确到产品' })
  productId: number | null;

  @Column({ name: 'sku_id', type: 'bigint', unsigned: true, nullable: true, comment: '规格，null=未明确到规格' })
  skuId: number | null;

  @Column({ name: 'platform_name', type: 'varchar', length: 64, nullable: true, comment: '原始平台名（未匹配时保留）' })
  platformName: string | null;

  @Column({ name: 'product_name', type: 'varchar', length: 128, nullable: true, comment: '原始产品名' })
  productName: string | null;

  @Column({ name: 'sku', type: 'varchar', length: 64, nullable: true, comment: '原始 SKU/规格名' })
  sku: string | null;

  @Column({ name: 'account', type: 'varchar', length: 64, nullable: true, comment: '推广账户' })
  account: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '投流金额' })
  amount: number;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注' })
  note: string | null;

  @Column({ length: 16, default: 'confirmed', comment: 'pending=待确认 / confirmed=已确认 / conflict=冲突隔离 / voided=已作废' })
  status: string;

  @Column({ length: 16, default: 'manual', comment: 'file=文件导入 / manual=手工录入' })
  source: string;

  @Column({ type: 'tinyint', default: 0, comment: '是否已作废（1=作废不参与计算，可与 status=voided 互相对应）' })
  voided: number;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true, comment: '来源文件 SHA256，防同一文件重复导入' })
  fileHash: string | null;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true })
  updatedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

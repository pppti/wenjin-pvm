import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 单品标准单位经济模型参数：每个「规格 SKU」按平台分别维护一套。
 * 平台扣费/物流/投流/商家优惠因平台而异；规格产品成本、包材、标准售价在 product_skus 表上。
 * platform_id 为 null 表示「通用默认」模型。
 */
@Entity('product_standards')
@Unique(['skuId', 'platformId'])
export class ProductStandard {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'sku_id', type: 'bigint', unsigned: true })
  skuId: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: 'null=通用默认' })
  platformId: number | null;

  @Column({ name: 'merchant_coupon', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '商家承担优惠（每件）' })
  merchantCoupon: number;

  @Column({ name: 'platform_fee_rate', type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '预计平台扣费率（0~1，按标准售价）' })
  platformFeeRate: number;

  @Column({ name: 'logistics_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '预计单件物流/操作费' })
  logisticsFee: number;

  @Column({ name: 'ad_rate', type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '目标投流率（0~1，按标准售价）' })
  adRate: number;

  @Column({ name: 'ad_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '预计单件投流成本（>0 时优先于投流率）' })
  adCost: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

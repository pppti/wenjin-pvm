import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 规格的价格与成本历史版本：售价/产品成本/包材成本按「生效日期」保存多版本，
 * 修改时不覆盖过去月份，历史利润按当时有效的版本计算。
 * platform_id 为 null 表示通用版本；有平台专属版本时优先使用平台版本。
 */
@Entity('sku_price_versions')
@Index(['skuId', 'effectiveFrom'])
export class SkuPriceVersion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'sku_id', type: 'bigint', unsigned: true })
  skuId: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: 'null=通用版本' })
  platformId: number | null;

  @Column({ name: 'effective_from', type: 'varchar', length: 10, comment: '生效日期 YYYY-MM-DD' })
  effectiveFrom: string;

  @Column({ name: 'effective_to', type: 'varchar', length: 10, nullable: true, comment: '失效日期（下一版本生效日的前一日），null=至今有效' })
  effectiveTo: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '标准售价' })
  price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '产品成本' })
  cost: number;

  @Column({ name: 'packing_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '包材成本' })
  packingCost: number;

  @Column({ name: 'processing_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '加工费' })
  processingFee: number;

  @Column({ name: 'change_reason', type: 'varchar', length: 255, nullable: true, comment: '修改原因（纠错必填）' })
  changeReason: string | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

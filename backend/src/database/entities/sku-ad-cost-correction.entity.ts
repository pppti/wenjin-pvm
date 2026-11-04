import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 单品投流「修正单」（第二十八轮 §2.2）：
 * 文件导入的投流原始记录只读，不允许直接修改；需要调整时建立修正单，覆盖产品归属/平台/月份/有效金额。
 * 一条修正单 = 一次修正，保留修改前快照、修改后值、原因、操作人、时间，形成可追溯的修正历史。
 * 汇总时按「最新有效版本」取值：有修正单用修正值，否则用原始值（原始记录不变）。
 */
@Entity('sku_ad_cost_corrections')
@Index(['skuAdCostId'])
@Index(['month'])
export class SkuAdCostCorrection {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'sku_ad_cost_id', type: 'bigint', unsigned: true, comment: '被修正的原始投流记录' })
  skuAdCostId: number;

  @Column({ length: 7, comment: '有效月份 YYYY-MM' })
  month: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: '有效平台' })
  platformId: number | null;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: '有效产品大类' })
  productId: number | null;

  @Column({ name: 'sku_id', type: 'bigint', unsigned: true, nullable: true, comment: '有效规格' })
  skuId: number | null;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '有效推广账户' })
  account: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '有效投流金额' })
  amount: number;

  @Column({ name: 'before_json', type: 'text', nullable: true, comment: '修改前快照 JSON（月份/平台/产品/规格/账户/金额）' })
  beforeJson: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true, comment: '修正原因' })
  reason: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注' })
  note: string | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

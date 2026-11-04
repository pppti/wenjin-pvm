import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 短周期经营快报：投流费用（文件/手工录入/无投流确认单独表）。
 * 粒度 = 统计周期 + 平台 + 标准产品大类（不拆 SKU）。
 */
@Entity('short_cycle_ad_costs')
@Index(['periodStart', 'periodEnd', 'platformId'])
export class ShortCycleAdCost {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'period_start', length: 10 })
  periodStart: string;

  @Column({ name: 'period_end', length: 10 })
  periodEnd: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: '标准产品大类，null=待映射' })
  productId: number | null;

  @Column({ name: 'product_name', type: 'varchar', length: 255, nullable: true, comment: '原始推广商品名' })
  productName: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '原始商品 ID/账户' })
  account: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  amount: number;

  @Column({ length: 16, default: 'manual', comment: 'file/manual' })
  source: string;

  @Column({ length: 16, default: 'confirmed', comment: 'confirmed/voided' })
  status: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ type: 'tinyint', default: 0, comment: '是否已随批次作废（1=已作废不参与计算）' })
  voided: number;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true })
  updatedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

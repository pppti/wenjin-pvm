import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 短周期经营快报：物流费（文件上传 / 手工录入）。
 * 粒度 = 统计周期 + 平台（不拆产品，物流费平台级）。
 */
@Entity('short_cycle_logistics')
@Index(['periodStart', 'periodEnd', 'platformId'])
export class ShortCycleLogistics {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'period_start', length: 10 })
  periodStart: string;

  @Column({ name: 'period_end', length: 10 })
  periodEnd: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: '平台，null=公共物流不分摊' })
  platformId: number | null;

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

  @Column({ type: 'tinyint', default: 0, comment: '是否已作废（1=不参与计算）' })
  voided: number;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true })
  updatedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

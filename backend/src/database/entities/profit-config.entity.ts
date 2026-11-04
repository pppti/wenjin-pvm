import { Column, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 平台警戒线配置：按「销售毛利率 / 贡献毛利率 / 净利率」三个指标，
 * 各维护「目标线 / 警戒线 / 严重线」三级阈值。
 * 未设置的阈值为 null（≠0，0 是一个合法的阈值）。
 * confirmed=0 表示仅是建议值/未确认，不触发预警；confirmed=1 才正式生效。
 */
@Entity('profit_config')
@Unique(['platformId', 'dimension'])
export class ProfitConfig {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ length: 16, default: 'month', comment: 'week/month' })
  dimension: string;

  // 销售毛利率
  @Column({ name: 'sales_gross_target', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  salesGrossTarget: number | null;
  @Column({ name: 'sales_gross_warning', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  salesGrossWarning: number | null;
  @Column({ name: 'sales_gross_severe', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  salesGrossSevere: number | null;

  // 贡献毛利率
  @Column({ name: 'contribution_target', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  contributionTarget: number | null;
  @Column({ name: 'contribution_warning', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  contributionWarning: number | null;
  @Column({ name: 'contribution_severe', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  contributionSevere: number | null;

  // 净利率
  @Column({ name: 'net_target', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  netTarget: number | null;
  @Column({ name: 'net_warning', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  netWarning: number | null;
  @Column({ name: 'net_severe', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer() })
  netSevere: number | null;

  @Column({ type: 'tinyint', default: 0, comment: '是否已确认 0=建议值未确认 1=已确认生效' })
  confirmed: number;

  @Column({ type: 'varchar', length: 32, nullable: true, comment: '来源 manual/suggested/reference' })
  source: string | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

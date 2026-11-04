import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 平台费用模板：每个平台分别维护费用项目，活动测算自动带出当前有效模板，可单次临时调整。
 * calcType：percent_trade=按成交金额百分比 / percent_paid=按实付金额百分比 / per_order=每单固定 / per_item=每件固定 / fixed=一次性固定 / manual=手工输入 / step=阶梯费率(extra JSON)。
 */
@Entity('platform_fee_templates')
@Index(['platformId'])
export class PlatformFeeTemplate {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 64, comment: '费用名称，如 平台佣金/技术服务费/运费险' })
  name: string;

  @Column({ name: 'calc_type', length: 32, default: 'percent_trade', comment: 'percent_trade/percent_paid/per_order/per_item/fixed/manual/step' })
  calcType: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '费率（百分比类型用，0~1）' })
  rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '固定金额（每单/每件/一次性/手工）' })
  amount: number;

  @Column({ type: 'varchar', length: 32, nullable: true, comment: '计算基数：trade_amount/paid_amount/order/item' })
  base: string | null;

  @Column({ type: 'tinyint', default: 1, comment: '是否默认启用' })
  enabled: number;

  @Column({ name: 'effective_from', type: 'varchar', length: 10, nullable: true, comment: '生效日期 YYYY-MM-DD' })
  effectiveFrom: string | null;

  @Column({ name: 'effective_to', type: 'varchar', length: 10, nullable: true, comment: '失效日期' })
  effectiveTo: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注' })
  note: string | null;

  @Column({ type: 'text', nullable: true, comment: '阶梯费率等扩展 JSON' })
  extra: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

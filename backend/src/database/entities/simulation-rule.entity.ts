import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('simulation_rules')
export class SimulationRule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 128 })
  name: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'commission_rate', type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '平台佣金率' })
  commissionRate: number;

  @Column({ name: 'ad_rate', type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '投流费率' })
  adRate: number;

  @Column({ name: 'logistics_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单件物流费' })
  logisticsFee: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 1, transformer: new ColumnNumericTransformer(), comment: '活动折扣 0~1' })
  discount: number;

  @Column({ name: 'other_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单件其他费用' })
  otherFee: number;

  @Column({ name: 'shop_coupon', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '店铺券' })
  shopCoupon: number;

  @Column({ name: 'platform_coupon', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '平台券' })
  platformCoupon: number;

  @Column({ name: 'platform_subsidy_rate', type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '平台补贴率' })
  platformSubsidyRate: number;

  @Column({ name: 'tech_service_rate', type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer(), comment: '技术服务费率' })
  techServiceRate: number;

  @Column({ name: 'gift_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单件赠品成本' })
  giftCost: number;

  @Column({ name: 'packing_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单件包材费' })
  packingFee: number;

  @Column({ type: 'json', nullable: true, comment: '自定义规则扩展' })
  extra: Record<string, any> | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

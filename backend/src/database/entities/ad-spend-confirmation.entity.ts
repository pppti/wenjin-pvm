import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * 产品级「确认无投流」：某产品在某平台某月明确无投流（区别于平台级 no_ad_confirmations，也区别于 0 元流水）。
 * product_id 可为空表示平台级确认（与 no_ad_confirmations 等价，但保留在此表便于统一撤销/追溯）。
 */
@Entity('ad_spend_confirmations')
@Index(['month', 'platformId', 'productId'])
export class AdSpendConfirmation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 7, comment: '月份 YYYY-MM' })
  month: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: '产品大类，null=平台级' })
  productId: number | null;

  @Column({ length: 16, default: 'confirmed', comment: 'confirmed/revoked' })
  status: string;

  @Column({ name: 'confirmed_by', type: 'bigint', unsigned: true, nullable: true })
  confirmedBy: number | null;

  @Column({ name: 'confirmed_at', type: 'datetime', nullable: true })
  confirmedAt: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注' })
  note: string | null;

  @Column({ name: 'revoked_at', type: 'datetime', nullable: true })
  revokedAt: Date | null;

  @Column({ name: 'revoked_by', type: 'bigint', unsigned: true, nullable: true })
  revokedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

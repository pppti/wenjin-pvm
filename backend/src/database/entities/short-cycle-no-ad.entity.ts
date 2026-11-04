import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * 短周期经营快报：投流「确认无投流」（平台级 product_id=null 或产品级）。
 */
@Entity('short_cycle_no_ad')
@Index(['periodStart', 'periodEnd', 'platformId', 'productId'])
export class ShortCycleNoAd {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'period_start', length: 10 })
  periodStart: string;

  @Column({ name: 'period_end', length: 10 })
  periodEnd: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true, comment: 'null=平台整段' })
  productId: number | null;

  @Column({ name: 'confirmed_by', type: 'bigint', unsigned: true, nullable: true })
  confirmedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

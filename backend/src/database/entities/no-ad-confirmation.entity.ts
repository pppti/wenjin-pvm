import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

/** 「确认本月无投流」：某平台某月确实没有投流，投流按 0 完整计算（区别于「尚未提供投流数据」） */
@Entity('no_ad_confirmations')
@Unique(['platformId', 'month'])
@Index(['month'])
export class NoAdConfirmation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 7, comment: '月份 YYYY-MM' })
  month: string;

  @Column({ name: 'confirmed_by', type: 'bigint', unsigned: true, nullable: true })
  confirmedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '备注/公司或账号' })
  note: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

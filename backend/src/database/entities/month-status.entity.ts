import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * 月度关账状态：数据上传中 → 待确认 → 已确认 → 已关账 → 已重新打开。
 * 已关账月份的正式金额、分类规则版本、来源文件指纹应固化，后续修改不得静默改变历史。
 */
@Entity('month_status')
@Index(['month', 'platformId'], { unique: true })
export class MonthStatus {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 7, comment: '月份 YYYY-MM' })
  month: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, comment: '平台，0=全公司/全局月份' })
  platformId: number;

  @Column({ length: 16, default: 'uploading', comment: 'uploading/pending/confirmed/closed/reopened' })
  status: string;

  @Column({ type: 'text', nullable: true, comment: '关账时的正式结果快照 JSON（指标/规则版本/文件指纹）' })
  snapshot: string | null;

  @Column({ name: 'closed_by', type: 'bigint', unsigned: true, nullable: true })
  closedBy: number | null;

  @Column({ name: 'closed_at', type: 'datetime', nullable: true })
  closedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

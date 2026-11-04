import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * 短周期经营快报：上传记录（聚水潭订单 / 投流文件）。
 */
@Entity('short_cycle_uploads')
export class ShortCycleUpload {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'period_start', length: 10 })
  periodStart: string;

  @Column({ name: 'period_end', length: 10 })
  periodEnd: string;

  @Column({ name: 'file_name', length: 255 })
  fileName: string;

  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true })
  fileHash: string | null;

  @Column({ name: 'file_url', type: 'varchar', length: 255, nullable: true, comment: '原始文件存储路径，供重新解析' })
  fileUrl: string | null;

  @Column({ name: 'file_type', length: 16, comment: 'jst/ad' })
  fileType: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'ad_file_kind', type: 'varchar', length: 16, nullable: true, comment: 'interval=区间明细 / cumulative=累计快照' })
  adFileKind: string | null;

  @Column({ length: 16, default: 'success', comment: 'success/voided' })
  status: string;

  @Column({ name: 'row_count', type: 'int', default: 0 })
  rowCount: number;

  @Column({ name: 'added_count', type: 'int', default: 0 })
  addedCount: number;

  @Column({ name: 'updated_count', type: 'int', default: 0 })
  updatedCount: number;

  @Column({ name: 'unchanged_count', type: 'int', default: 0 })
  unchangedCount: number;

  @Column({ name: 'uploaded_by', type: 'bigint', unsigned: true, nullable: true })
  uploadedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('upload_records')
export class UploadRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ length: 7, comment: 'YYYY-MM' })
  month: string;

  @Column({ type: 'varchar', length: 16, nullable: true, comment: 'YYYY-Www' })
  week: string | null;

  @Column({ name: 'file_name', length: 255 })
  fileName: string;

  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true, comment: '文件SHA256哈希，用于防重复导入' })
  fileHash: string | null;

  @Column({ name: 'file_url', type: 'varchar', length: 500, nullable: true })
  fileUrl: string | null;

  @Column({ name: 'file_type', length: 16, default: 'excel' })
  fileType: string;

  @Column({ name: 'record_type', length: 16, default: 'summary', comment: 'summary总账/detail明细' })
  recordType: string;

  @Column({ name: 'compute_status', type: 'varchar', length: 16, default: 'formal', comment: '计算状态：formal=正式入账 / verification=仅核验不入账 / voided=已作废' })
  computeStatus: string;

  @Column({ name: 'detected_type', type: 'varchar', length: 32, nullable: true, comment: '识别出的文件类型（jst_order/pinduoduo/tmall/douyin/xiaohongshu/erp/…）' })
  detectedType: string | null;

  @Column({ length: 16, default: 'parsing', comment: 'parsing/success/failed' })
  status: string;

  @Column({ name: 'row_count', type: 'int', default: 0 })
  rowCount: number;

  @Column({ name: 'error_msg', type: 'text', nullable: true })
  errorMsg: string | null;

  @Column({ name: 'uploaded_by', type: 'bigint', unsigned: true, nullable: true })
  uploadedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

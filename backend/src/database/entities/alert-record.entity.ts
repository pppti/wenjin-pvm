import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('alert_records')
@Index(['platformId', 'month'])
export class AlertRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 7 })
  month: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  week: string | null;

  @Column({ length: 16, comment: 'gross_margin/net_margin' })
  metric: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  threshold: number;

  @Column({ length: 16, comment: 'normal/warning/severe' })
  level: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('base_costs')
@Index(['platformId', 'month'])
export class BaseCost {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 7 })
  month: string;

  @Column({ length: 128, comment: '成本项名称（自定义内容）' })
  name: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  amount: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

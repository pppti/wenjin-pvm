import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('expense_data')
@Index(['platformId', 'month'])
export class ExpenseData {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'upload_id', type: 'bigint', unsigned: true, nullable: true })
  uploadId: number | null;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true })
  productId: number | null;

  @Column({ length: 7 })
  month: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  week: string | null;

  @Column({ name: 'total_expense', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  totalExpense: number;

  @Column({ name: 'ad_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  adCost: number;

  @Column({ name: 'logistics_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  logisticsCost: number;

  @Column({ name: 'other_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  otherCost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '提现金额（不计入支出）' })
  withdrawal: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

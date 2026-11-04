import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('salary_allocations')
export class SalaryAllocation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'salary_id', type: 'bigint', unsigned: true })
  salaryId: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  amount: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  ratio: number;

  @Column({ length: 16, default: 'manual', comment: 'manual/sales_ratio/profit_ratio' })
  method: string;
}

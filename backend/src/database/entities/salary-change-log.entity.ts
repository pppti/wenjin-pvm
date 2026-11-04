import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/** 工资修改日志：记录每次修改的前后金额与操作人，用于「查看」追溯 */
@Entity('salary_change_logs')
@Index(['salaryId'])
export class SalaryChangeLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'salary_id', type: 'bigint', unsigned: true })
  salaryId: number;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true })
  employeeId: number;

  @Column({ length: 7 })
  month: string;

  @Column({ name: 'before_total', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  beforeTotal: number;

  @Column({ name: 'after_total', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  afterTotal: number;

  @Column({ name: 'before_detail', type: 'text', nullable: true, comment: '修改前 JSON' })
  beforeDetail: string | null;

  @Column({ name: 'after_detail', type: 'text', nullable: true, comment: '修改后 JSON' })
  afterDetail: string | null;

  @Column({ name: 'operator_id', type: 'bigint', unsigned: true, nullable: true })
  operatorId: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

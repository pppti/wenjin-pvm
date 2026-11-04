import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('finance_categories')
export class FinanceCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'parent_id', type: 'bigint', unsigned: true, nullable: true })
  parentId: number | null;

  @Column({ length: 64 })
  name: string;

  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ length: 16, default: 'expense', comment: 'income/expense' })
  type: string;

  @Column({ type: 'varchar', length: 32, nullable: true, comment: '叶子类目对应的标准列 revenue/refund/ad/logistics/other/withdrawal' })
  rollup: string | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

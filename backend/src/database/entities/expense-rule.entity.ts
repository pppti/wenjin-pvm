import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('expense_rules')
export class ExpenseRule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 32, comment: '归类 withdrawal/refund/ad/logistics/other' })
  category: string;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: '平台，null=通用' })
  platformId: number | null;

  @Column({ length: 64, comment: '关键词/类型值' })
  keyword: string;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

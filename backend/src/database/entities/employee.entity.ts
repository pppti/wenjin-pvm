import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('employees')
export class Employee {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 64 })
  name: string;

  @Column({ name: 'employee_no', type: 'varchar', length: 32, nullable: true })
  employeeNo: string | null;

  @Column({ name: 'scope_type', type: 'varchar', length: 16, nullable: true, comment: '负责范围 all=全部平台 specific=指定平台 public=公司公共 null=未配置' })
  scopeType: string | null;

  @Column({ type: 'tinyint', default: 1, comment: '1在职 0离职' })
  status: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

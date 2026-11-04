import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'parent_id', type: 'bigint', unsigned: true, nullable: true })
  parentId: number | null;

  @Column({ length: 64 })
  name: string;

  @Column({ length: 64, unique: true })
  code: string;

  @Column({ length: 16, default: 'api', comment: 'menu/api/action' })
  type: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  route: string | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

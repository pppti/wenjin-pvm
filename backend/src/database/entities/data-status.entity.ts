import { Column, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';

@Entity('data_status')
@Unique(['platformId', 'month'])
export class DataStatus {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 7 })
  month: string;

  @Column({ name: 'has_sales', type: 'tinyint', default: 0 })
  hasSales: number;

  @Column({ name: 'has_ad', type: 'tinyint', default: 0 })
  hasAd: number;

  @Column({ name: 'has_logistics', type: 'tinyint', default: 0 })
  hasLogistics: number;

  @Column({ name: 'has_other', type: 'tinyint', default: 0 })
  hasOther: number;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

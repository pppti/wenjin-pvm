import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/** 云仓拦截整理入库费按平台的分摊（bill_id + platform_id 唯一）。默认不摊（作公共物流），用户可手工指定或按单量比例分摊 */
@Entity('logistics_intercept_allocations')
@Index(['billId', 'platformId'])
export class LogisticsInterceptAllocation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'bill_id', type: 'bigint', unsigned: true })
  billId: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  amount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

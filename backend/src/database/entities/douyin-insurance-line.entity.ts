import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 抖音「保费支出」保单子明细：71 条保单对应主账 39 笔保费扣款。
 * 只作明细追溯，不进入利润计算（主账动账明细里的保费 44.10 才计入一次）。
 */
@Entity('douyin_insurance_lines')
@Index(['flowNo'])
export class DouyinInsuranceLine {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ name: 'insurance_no', type: 'varchar', length: 64, nullable: true, comment: '保险单号' })
  insuranceNo: string | null;

  @Column({ name: 'flow_no', type: 'varchar', length: 64, nullable: true, comment: '动账流水号（对应主账扣款）' })
  flowNo: string | null;

  @Column({ name: 'sub_order_no', type: 'varchar', length: 64, nullable: true, comment: '关联子订单号' })
  subOrderNo: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '摘要描述，如 退换货运费险' })
  description: string | null;

  @Column({ name: 'occur_time', type: 'varchar', length: 32, nullable: true })
  occurTime: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  amount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

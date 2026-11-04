import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * 销售对账「跨期自动核验」运行记录（第二十八轮 §4.3）：
 * 新月份平台账单上传并确认后，自动对上月及更早「待下月账单」的跨期订单重新执行逐单匹配与金额核验，
 * 每次运行保留执行时间、使用批次、匹配数量、差异数量、规则版本，供追溯与验收（验收测试 14）。
 */
@Entity('reconciliation_verifications')
@Index(['platformId', 'month'])
export class ReconciliationVerification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ length: 7, comment: '被核验的月份（上月/更早，YYYY-MM）' })
  month: string;

  @Column({ name: 'trigger_month', length: 7, comment: '触发本次核验的新账单月份' })
  triggerMonth: string;

  @Column({ length: 24, comment: '核验结果：completed=完成 / diff_pending=有差异待确认 / ready=有未匹配待处理 / exception=异常' })
  status: string;

  @Column({ name: 'matched_count', type: 'int', default: 0, comment: '匹配订单数' })
  matchedCount: number;

  @Column({ name: 'unmatched_count', type: 'int', default: 0, comment: '无法匹配订单数' })
  unmatchedCount: number;

  @Column({ name: 'diff_count', type: 'int', default: 0, comment: '金额差异笔数' })
  diffCount: number;

  @Column({ name: 'unconfirmed_diff_count', type: 'int', default: 0, comment: '未确认差异笔数' })
  unconfirmedDiffCount: number;

  @Column({ name: 'cross_amount_diff', type: 'decimal', precision: 18, scale: 2, default: 0, comment: '跨期金额差异合计' })
  crossAmountDiff: number;

  @Column({ name: 'rule_version', type: 'int', nullable: true, comment: '匹配/分类规则版本' })
  ruleVersion: number | null;

  @Column({ name: 'source_batch', type: 'varchar', length: 255, nullable: true, comment: '使用批次（新账单批次号）' })
  sourceBatch: string | null;

  @Column({ name: 'executed_by', type: 'bigint', unsigned: true, nullable: true, comment: '触发人（自动触发为 null）' })
  executedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

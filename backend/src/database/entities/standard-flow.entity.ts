import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 标准化资金流水表：把各平台原始账务明细统一成一行一条的标准结构。
 * 原始行不能被分类规则覆盖，分类/匹配结果写在这里的字段上，可重算。
 */
@Entity('standard_flows')
@Index(['platformId', 'month'])
@Index(['flowNo'])
@Index(['orderNo'])
export class StandardFlow {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'batch_id', type: 'bigint', unsigned: true, nullable: true })
  batchId: number | null;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true })
  platformId: number;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '店铺/账户' })
  shop: string | null;

  @Column({ length: 7, comment: '账单月份 YYYY-MM' })
  month: string;

  @Column({ name: 'occur_time', type: 'varchar', length: 32, nullable: true })
  occurTime: string | null;

  @Column({ name: 'flow_no', type: 'varchar', length: 64, nullable: true, comment: '资金流水号' })
  flowNo: string | null;

  @Column({ name: 'order_no', type: 'varchar', length: 64, nullable: true })
  orderNo: string | null;

  @Column({ name: 'sub_order_no', type: 'varchar', length: 64, nullable: true })
  subOrderNo: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true, comment: 'income/expense' })
  direction: string | null;

  @Column({ name: 'raw_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  rawAmount: number;

  @Column({ name: 'std_amount', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '收入正、支出负' })
  stdAmount: number;

  @Column({ name: 'raw_type', type: 'varchar', length: 64, nullable: true, comment: '原始账务类型' })
  rawType: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  remark: string | null;

  @Column({ name: 'category_l1', type: 'varchar', length: 64, nullable: true })
  categoryL1: string | null;

  @Column({ name: 'category_l2', type: 'varchar', length: 64, nullable: true })
  categoryL2: string | null;

  @Column({ name: 'category_l3', type: 'varchar', length: 64, nullable: true })
  categoryL3: string | null;

  @Column({ name: 'in_pnl', type: 'tinyint', default: 1, comment: '是否进入利润表' })
  inPnl: number;

  @Column({ name: 'is_transfer', type: 'tinyint', default: 0, comment: '是否资金划转（提现/转账/充值）' })
  isTransfer: number;

  @Column({ name: 'is_matched', type: 'tinyint', default: 0, comment: '是否已匹配ERP订单' })
  isMatched: number;

  @Column({ name: 'match_method', type: 'varchar', length: 32, nullable: true })
  matchMethod: string | null;

  @Column({ name: 'match_confidence', type: 'varchar', length: 16, nullable: true })
  matchConfidence: string | null;

  @Column({ name: 'source_row_no', type: 'int', nullable: true, comment: '来源文件行号' })
  sourceRowNo: number | null;

  @Column({ name: 'source_sheet', type: 'varchar', length: 64, nullable: true, comment: '来源 Sheet 名' })
  sourceSheet: string | null;

  @Column({ name: 'record_key', type: 'varchar', length: 64, nullable: true, comment: '记录唯一键（平台+文件类型+流水号+时间+金额+类型+方向 哈希），防重复入账' })
  recordKey: string | null;

  @Column({ name: 'source_file_role', type: 'varchar', length: 32, nullable: true, comment: '来源文件角色：交易明细 / 汇总核验 / ERP辅助' })
  sourceFileRole: string | null;

  @Column({ name: 'exclusion_reason', type: 'varchar', length: 255, nullable: true, comment: '不计入经营统计的原因' })
  exclusionReason: string | null;

  @Column({ name: 'rule_version', type: 'int', nullable: true, comment: '实际使用的分类规则版本' })
  ruleVersion: number | null;

  @Column({ type: 'tinyint', default: 0, comment: '是否已作废（手工录入作废，保留审计不物理删除）' })
  voided: number;

  @Column({ name: 'voided_by', type: 'bigint', unsigned: true, nullable: true })
  voidedBy: number | null;

  @Column({ name: 'voided_at', type: 'datetime', nullable: true })
  voidedAt: Date | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true, comment: '录入人' })
  createdBy: number | null;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true, comment: '最后修改人' })
  updatedBy: number | null;

  @Column({ name: 'updated_at', type: 'datetime', nullable: true, comment: '最后修改时间' })
  updatedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

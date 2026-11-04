import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * 标准财务类目字典：唯一编码 + 一级/二级类目 + 收支方向 + 进入哪些经营指标。
 * 分类规则只能映射到这里定义的标准类目，不能由页面临时创建口径。
 */
@Entity('standard_categories')
@Index(['code'], { unique: true })
export class StandardCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 64, comment: '唯一类目编码，如 REVENUE_GOODS_SALES' })
  code: string;

  @Column({ name: 'l1', length: 32, comment: '一级类目 revenue/refund/ad/logistics/other/withdrawal' })
  l1: string;

  @Column({ name: 'l2', length: 64, comment: '二级类目，如 商品销售收入' })
  l2: string;

  @Column({ length: 16, default: 'both', comment: '收支方向 income/expense/both' })
  direction: string;

  @Column({ name: 'in_revenue', type: 'tinyint', default: 0, comment: '计入销售收入合计' })
  inRevenue: number;

  @Column({ name: 'in_refund', type: 'tinyint', default: 0, comment: '计入退款合计' })
  inRefund: number;

  @Column({ name: 'in_ad', type: 'tinyint', default: 0, comment: '计入投流费用' })
  inAd: number;

  @Column({ name: 'in_logistics', type: 'tinyint', default: 0, comment: '计入物流费用' })
  inLogistics: number;

  @Column({ name: 'in_other', type: 'tinyint', default: 0, comment: '计入其他经营费用' })
  inOther: number;

  @Column({ name: 'in_expense', type: 'tinyint', default: 0, comment: '计入经营总支出' })
  inExpense: number;

  @Column({ name: 'in_profit', type: 'tinyint', default: 1, comment: '进入经营/利润计算（资金划转=0）' })
  inProfit: number;

  @Column({ type: 'tinyint', default: 1, comment: '启用状态' })
  enabled: number;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

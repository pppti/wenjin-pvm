import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * 原始项目 → 标准类目 的映射规则表。
 * 多条规则命中时取优先级最高且当前生效（effectiveFrom<=今天<=effectiveTo）的一条；
 * 每次修改生成新版本（旧版本 effectiveTo 被关闭），历史流水记录实际使用的规则版本。
 */
@Entity('category_mapping_rules')
@Index(['platformId', 'fileType', 'priority'])
export class CategoryMappingRule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true, comment: '平台，null=通用' })
  platformId: number | null;

  @Column({ name: 'file_type', type: 'varchar', length: 32, nullable: true, comment: '文件类型（erp/pinduoduo/tmall/douyin/xiaohongshu/jst_order/…），null=通用' })
  fileType: string | null;

  @Column({ name: 'sheet_type', type: 'varchar', length: 64, nullable: true, comment: 'Sheet 名/数据区类型，null=通用' })
  sheetType: string | null;

  @Column({ name: 'raw_type', type: 'varchar', length: 64, nullable: true, comment: '原始账务类型（精确匹配优先）' })
  rawType: string | null;

  @Column({ name: 'keyword_pattern', type: 'varchar', length: 255, nullable: true, comment: '描述/备注关键词正则' })
  keywordPattern: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true, comment: '收支方向 income/expense，null=不限' })
  direction: string | null;

  @Column({ name: 'category_code', length: 64, comment: '映射的标准类目编码' })
  categoryCode: string;

  @Column({ type: 'int', default: 100, comment: '优先级（越小越高）' })
  priority: number;

  @Column({ name: 'effective_from', type: 'varchar', length: 10, nullable: true, comment: '生效日期 YYYY-MM-DD' })
  effectiveFrom: string | null;

  @Column({ name: 'effective_to', type: 'varchar', length: 10, nullable: true, comment: '失效日期' })
  effectiveTo: string | null;

  @Column({ type: 'int', default: 1, comment: '规则版本号' })
  version: number;

  @Column({ type: 'tinyint', default: 1, comment: '启用状态' })
  enabled: number;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true })
  createdBy: number | null;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true })
  updatedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * 平台 SKU 别名：同一产品在不同平台有不同款号/商品名。
 * 聚水潭里 xrz-01/03/05 可直接匹配内部规格；长数字款号需用户确认后映射到此表。
 */
@Entity('sku_aliases')
@Index(['platformId', 'platformSku'])
@Index(['skuId'])
export class SkuAlias {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'platform_sku', type: 'varchar', length: 64, comment: '平台款号（长数字等）' })
  platformSku: string;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true })
  productId: number | null;

  @Column({ name: 'sku_id', type: 'bigint', unsigned: true, nullable: true, comment: '对应内部规格' })
  skuId: number | null;

  @Column({ name: 'platform_product_name', type: 'varchar', length: 255, nullable: true })
  platformProductName: string | null;

  @Column({ type: 'varchar', length: 16, default: 'mapped', comment: 'mapped=已映射 ignored=忽略(无需映射)' })
  status: string;

  @Column({ type: 'varchar', length: 255, nullable: true, comment: '忽略原因' })
  ignoreReason: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

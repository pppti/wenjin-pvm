import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

/**
 * 产品规格（SKU）：同一产品的不同盒数/片数/组合数量。
 * 每个规格分别维护标准售价、产品成本、包材成本、换算系数（基础销售单位倍数）。
 */
@Entity('product_skus')
@Index(['productId'])
@Index(['sku'])
export class ProductSku {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true })
  productId: number;

  @Column({ length: 64, comment: '规格 SKU，如 XRZ-01' })
  sku: string;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '规格名称，如 1盒装' })
  name: string | null;

  @Column({ name: 'conversion_factor', type: 'int', default: 1, comment: '规格换算系数：1个规格 = N 个基础销售单位' })
  conversionFactor: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '规格产品成本' })
  cost: number;

  @Column({ name: 'packing_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '包材成本' })
  packingCost: number;

  @Column({ name: 'processing_fee', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '加工费' })
  processingFee: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '标准售价' })
  price: number;

  @Column({ type: 'tinyint', default: 1 })
  status: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

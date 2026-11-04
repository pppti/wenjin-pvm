import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '产品编码，如 XRZ' })
  code: string | null;

  @Column({ length: 128 })
  name: string;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '规格' })
  spec: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '成本价' })
  cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '售价' })
  price: number;

  @Column({ name: 'packing_cost', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer(), comment: '单位包材成本' })
  packingCost: number;

  @Column({ name: 'platform_id', type: 'bigint', unsigned: true, nullable: true })
  platformId: number | null;

  @Column({ name: 'gross_margin_line', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer(), comment: '该产品毛利率警戒线' })
  grossMarginLine: number | null;

  @Column({ name: 'net_margin_line', type: 'decimal', precision: 6, scale: 4, nullable: true, transformer: new ColumnNumericTransformer(), comment: '该产品净利率警戒线' })
  netMarginLine: number | null;

  @Column({ type: 'tinyint', default: 1 })
  status: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnNumericTransformer } from '../../common/transformers/numeric.transformer';

@Entity('simulation_items')
export class SimulationItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'simulation_id', type: 'bigint', unsigned: true })
  simulationId: number;

  @Column({ name: 'product_id', type: 'bigint', unsigned: true, nullable: true })
  productId: number | null;

  @Column({ name: 'product_name', type: 'varchar', length: 128, nullable: true })
  productName: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  spec: string | null;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  revenue: number;

  @Column({ name: 'gross_profit', type: 'decimal', precision: 18, scale: 2, default: 0, transformer: new ColumnNumericTransformer() })
  grossProfit: number;

  @Column({ name: 'gross_margin', type: 'decimal', precision: 18, scale: 4, default: 0, transformer: new ColumnNumericTransformer() })
  grossMargin: number;

  @Column({ length: 16, default: 'normal' })
  alertLevel: string;

  @Column({ type: 'json', nullable: true, comment: '计算过程与中间值快照（天猫公式的每一步）' })
  detail: Record<string, any> | null;
}

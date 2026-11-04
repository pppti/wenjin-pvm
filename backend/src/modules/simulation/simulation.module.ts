import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ProductSkusController,
  ProductsController,
  SimulationController,
  SimulationRulesController,
  SkuAliasesController,
} from './simulation.controller';
import { SimulationService } from './simulation.service';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { ProductStandard } from '../../database/entities/product-standard.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { JstOrderLine } from '../../database/entities/jst-order-line.entity';
import { SimulationRule } from '../../database/entities/simulation-rule.entity';
import { Simulation } from '../../database/entities/simulation.entity';
import { SimulationItem } from '../../database/entities/simulation-item.entity';
import { Platform } from '../../database/entities/platform.entity';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { SkuPriceVersion } from '../../database/entities/sku-price-version.entity';
import { PlatformFeeTemplate } from '../../database/entities/platform-fee-template.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      ProductSku,
      ProductStandard,
      SkuAlias,
      JstOrderLine,
      SimulationRule,
      Simulation,
      SimulationItem,
      Platform,
      ProfitConfig,
      SkuPriceVersion,
      PlatformFeeTemplate,
    ]),
  ],
  controllers: [ProductsController, ProductSkusController, SkuAliasesController, SimulationRulesController, SimulationController],
  providers: [SimulationService],
})
export class SimulationModule {}

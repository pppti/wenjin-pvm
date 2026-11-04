import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SummaryController } from './summary.controller';
import { SummaryService } from './summary.service';
import { Platform } from '../../database/entities/platform.entity';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductCostHistory } from '../../database/entities/product-cost-history.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { StandardFlow } from '../../database/entities/standard-flow.entity';
import { SkuPriceVersion } from '../../database/entities/sku-price-version.entity';
import { LogisticsInterceptAllocation } from '../../database/entities/logistics-intercept-allocation.entity';
import { SalesReconciliation } from '../../database/entities/sales-reconciliation.entity';
import { SkuAdCost } from '../../database/entities/sku-ad-cost.entity';
import { NoAdConfirmation } from '../../database/entities/no-ad-confirmation.entity';
import { MonthStatus } from '../../database/entities/month-status.entity';
import { StandardCategory } from '../../database/entities/standard-category.entity';
import { AdSpendConfirmation } from '../../database/entities/ad-spend-confirmation.entity';
import { CategoryMappingRule } from '../../database/entities/category-mapping-rule.entity';
import { ReconciliationDiffConfirmation } from '../../database/entities/reconciliation-diff-confirmation.entity';
import { SkuAdCostCorrection } from '../../database/entities/sku-ad-cost-correction.entity';
import { ReconciliationVerification } from '../../database/entities/reconciliation-verification.entity';
import { SalaryModule } from '../salary/salary.module';

@Module({
  imports: [TypeOrmModule.forFeature([Platform, ProfitConfig, Product, ProductCostHistory, ProductSku, SkuAlias, StandardFlow, SkuPriceVersion, LogisticsInterceptAllocation, SalesReconciliation, SkuAdCost, NoAdConfirmation, MonthStatus, StandardCategory, AdSpendConfirmation, CategoryMappingRule, ReconciliationDiffConfirmation, SkuAdCostCorrection, ReconciliationVerification]), SalaryModule],
  controllers: [SummaryController],
  providers: [SummaryService],
  exports: [SummaryService],
})
export class SummaryModule {}

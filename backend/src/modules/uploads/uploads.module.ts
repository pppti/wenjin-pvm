import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UploadsController, UploadTemplatesController, ExpenseRulesController, FinanceCategoriesController } from './uploads.controller';
import { UploadsService } from './uploads.service';
import { UploadRecord } from '../../database/entities/upload-record.entity';
import { SalesData } from '../../database/entities/sales-data.entity';
import { ExpenseData } from '../../database/entities/expense-data.entity';
import { UploadTemplate } from '../../database/entities/upload-template.entity';
import { ExpenseRule } from '../../database/entities/expense-rule.entity';
import { FinanceCategory } from '../../database/entities/finance-category.entity';
import { Product } from '../../database/entities/product.entity';
import { StandardFlow } from '../../database/entities/standard-flow.entity';
import { ErpOrder } from '../../database/entities/erp-order.entity';
import { JstOrderLine } from '../../database/entities/jst-order-line.entity';
import { LogisticsBill } from '../../database/entities/logistics-bill.entity';
import { LogisticsInterceptAllocation } from '../../database/entities/logistics-intercept-allocation.entity';
import { SkuAdCost } from '../../database/entities/sku-ad-cost.entity';
import { Platform } from '../../database/entities/platform.entity';
import { StandardCategory } from '../../database/entities/standard-category.entity';
import { CategoryMappingRule } from '../../database/entities/category-mapping-rule.entity';
import { MonthStatus } from '../../database/entities/month-status.entity';
import { DouyinInsuranceLine } from '../../database/entities/douyin-insurance-line.entity';
import { SkuAdCostCorrection } from '../../database/entities/sku-ad-cost-correction.entity';
import { StorageModule } from '../storage/storage.module';
import { SummaryModule } from '../summary/summary.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UploadRecord, SalesData, ExpenseData, UploadTemplate, ExpenseRule, FinanceCategory, Product, StandardFlow, ErpOrder, JstOrderLine, LogisticsBill, LogisticsInterceptAllocation, SkuAdCost, Platform, StandardCategory, CategoryMappingRule, MonthStatus, DouyinInsuranceLine, SkuAdCostCorrection]),
    StorageModule,
    SummaryModule,
  ],
  controllers: [UploadsController, UploadTemplatesController, ExpenseRulesController, FinanceCategoriesController],
  providers: [UploadsService],
})
export class UploadsModule {}

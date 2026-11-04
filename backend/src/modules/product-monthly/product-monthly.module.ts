import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductMonthlyController } from './product-monthly.controller';
import { ProductMonthlyService } from './product-monthly.service';
import { ProductMonthlyOrderBatch, ProductMonthlyOrder, ProductMonthlyAdBatch, ProductMonthlyAdCost, ProductMonthlyMapping } from '../../database/entities/product-monthly.entity';
import { Platform } from '../../database/entities/platform.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ProductMonthlyOrderBatch, ProductMonthlyOrder, ProductMonthlyAdBatch, ProductMonthlyAdCost, ProductMonthlyMapping, Platform, Product, ProductSku, SkuAlias])],
  controllers: [ProductMonthlyController],
  providers: [ProductMonthlyService],
  exports: [ProductMonthlyService],
})
export class ProductMonthlyModule {}

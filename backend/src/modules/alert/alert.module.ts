import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertController } from './alert.controller';
import { AlertService } from './alert.service';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { Platform } from '../../database/entities/platform.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { ProductStandard } from '../../database/entities/product-standard.entity';
import { SummaryModule } from '../summary/summary.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProfitConfig, Platform, Product, ProductSku, ProductStandard]),
    SummaryModule,
  ],
  controllers: [AlertController],
  providers: [AlertService],
})
export class AlertModule {}

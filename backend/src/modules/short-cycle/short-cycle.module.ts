import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShortCycleController } from './short-cycle.controller';
import { ShortCycleService } from './short-cycle.service';
import { ShortCycleOrder } from '../../database/entities/short-cycle-order.entity';
import { ShortCycleAdCost } from '../../database/entities/short-cycle-ad-cost.entity';
import { ShortCycleNoAd } from '../../database/entities/short-cycle-no-ad.entity';
import { ShortCycleUpload } from '../../database/entities/short-cycle-upload.entity';
import { Platform } from '../../database/entities/platform.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { ShortCycleAdCorrection } from '../../database/entities/short-cycle-ad-correction.entity';
import { ShortCycleLogistics } from '../../database/entities/short-cycle-logistics.entity';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [TypeOrmModule.forFeature([ShortCycleOrder, ShortCycleAdCost, ShortCycleNoAd, ShortCycleUpload, Platform, Product, ProductSku, SkuAlias, ShortCycleAdCorrection, ShortCycleLogistics]), StorageModule],
  controllers: [ShortCycleController],
  providers: [ShortCycleService],
  exports: [ShortCycleService],
})
export class ShortCycleModule {}

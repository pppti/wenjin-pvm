import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BaseCostController } from './base-cost.controller';
import { BaseCostService } from './base-cost.service';
import { BaseCost } from '../../database/entities/base-cost.entity';
import { Platform } from '../../database/entities/platform.entity';

@Module({
  imports: [TypeOrmModule.forFeature([BaseCost, Platform])],
  controllers: [BaseCostController],
  providers: [BaseCostService],
})
export class BaseCostModule {}

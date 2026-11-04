import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformsController } from './platforms.controller';
import { PlatformsService } from './platforms.service';
import { Platform } from '../../database/entities/platform.entity';
import { ProfitConfig } from '../../database/entities/profit-config.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Platform, ProfitConfig])],
  controllers: [PlatformsController],
  providers: [PlatformsService],
  exports: [PlatformsService],
})
export class PlatformsModule {}

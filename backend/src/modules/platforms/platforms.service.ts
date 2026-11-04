import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Platform } from '../../database/entities/platform.entity';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { UpdatePlatformDto } from './dto/update-platform.dto';

@Injectable()
export class PlatformsService {
  constructor(
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(ProfitConfig) private readonly profitConfigs: Repository<ProfitConfig>,
  ) {}

  async list() {
    const platforms = await this.platforms.find({ order: { sortOrder: 'ASC' } });
    const configs = await this.profitConfigs.find({ where: { dimension: 'month' } });
    return platforms.map((p) => ({
      ...p,
      profitConfig: configs.find((c) => c.platformId === p.id) ?? null,
    }));
  }

  async update(id: number, dto: UpdatePlatformDto) {
    const platform = await this.platforms.findOne({ where: { id } });
    if (!platform) throw new NotFoundException('平台不存在');
    await this.platforms.update(id, dto);
    return this.platforms.findOne({ where: { id } });
  }
}

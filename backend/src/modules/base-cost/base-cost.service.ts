import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { BaseCost } from '../../database/entities/base-cost.entity';
import { Platform } from '../../database/entities/platform.entity';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CreateBaseCostDto } from './dto/create-base-cost.dto';
import { UpdateBaseCostDto } from './dto/update-base-cost.dto';
import { QueryBaseCostDto } from './dto/query-base-cost.dto';

@Injectable()
export class BaseCostService {
  constructor(
    @InjectRepository(BaseCost) private readonly baseCosts: Repository<BaseCost>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    private readonly dataSource: DataSource,
  ) {}

  async list(query: QueryBaseCostDto, user: AuthenticatedUser) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const qb = this.baseCosts.createQueryBuilder('c');
    if (query.platformId) qb.andWhere('c.platform_id = :platformId', { platformId: query.platformId });
    if (query.month) qb.andWhere('c.month = :month', { month: query.month });
    if (user.platformIds.length) qb.andWhere('c.platform_id IN (:...pids)', { pids: user.platformIds });

    qb.orderBy('c.created_at', 'DESC').skip((page - 1) * pageSize).take(pageSize);
    const [list, total] = await qb.getManyAndCount();

    // 汇总当前筛选条件下的总成本
    const pids = query.platformId ? [query.platformId] : user.platformIds;
    let totalAmount = 0;
    if (pids.length && query.month) {
      const rows = await this.dataSource.query(
        `SELECT COALESCE(SUM(amount),0) AS total FROM base_costs
         WHERE month = ? AND platform_id IN (${pids.map(() => '?').join(',')})`,
        [query.month, ...pids],
      );
      totalAmount = Number(rows[0]?.total ?? 0);
    }

    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const data = list.map((c) => ({ ...c, platformName: nameMap.get(c.platformId) ?? '' }));

    return { list: data, total, page, pageSize, totalAmount };
  }

  async create(dto: CreateBaseCostDto, user: AuthenticatedUser) {
    const cost = await this.baseCosts.save(
      this.baseCosts.create({
        platformId: dto.platformId,
        month: dto.month,
        name: dto.name,
        amount: dto.amount,
        note: dto.note ?? null,
        createdBy: user.userId,
      }),
    );
    return cost;
  }

  async update(id: number, dto: UpdateBaseCostDto) {
    const cost = await this.baseCosts.findOne({ where: { id } });
    if (!cost) throw new NotFoundException('成本项不存在');
    await this.baseCosts.update(id, dto);
    return this.baseCosts.findOne({ where: { id } });
  }

  async remove(id: number) {
    const cost = await this.baseCosts.findOne({ where: { id } });
    if (!cost) throw new NotFoundException('成本项不存在');
    await this.baseCosts.delete(id);
    return { success: true };
  }
}

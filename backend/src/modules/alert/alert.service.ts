import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { Platform } from '../../database/entities/platform.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { ProductStandard } from '../../database/entities/product-standard.entity';
import { UpdateConfigsDto, SuggestConfigsDto } from './dto/update-configs.dto';
import { SummaryService } from '../summary/summary.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

const SOURCE_TEXT: Record<string, string> = {
  manual: '手工设置',
  suggested: '产品组合建议',
  reference: '历史参考',
};

@Injectable()
export class AlertService {
  constructor(
    @InjectRepository(ProfitConfig) private readonly profitConfigs: Repository<ProfitConfig>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductSku) private readonly productSkus: Repository<ProductSku>,
    @InjectRepository(ProductStandard) private readonly productStandards: Repository<ProductStandard>,
    private readonly summary: SummaryService,
  ) {}

  /** 返回所有平台 + 各自配置（无配置的平台也返回，供用户首次设置） */
  async listConfigs() {
    const platforms = await this.platforms.find({ order: { sortOrder: 'ASC' } });
    const configs = await this.profitConfigs.find();
    const configMap = new Map<number, ProfitConfig>(
      configs.filter((c) => c.dimension === 'month').map((c) => [c.platformId ?? -1, c]),
    );
    return platforms.map((p) => {
      const c = configMap.get(p.id);
      return {
        ...(c ?? {
          platformId: p.id,
          dimension: 'month',
          salesGrossTarget: null,
          salesGrossWarning: null,
          salesGrossSevere: null,
          contributionTarget: null,
          contributionWarning: null,
          contributionSevere: null,
          netTarget: null,
          netWarning: null,
          netSevere: null,
          confirmed: 0,
          source: null,
        }),
        platformName: p.name,
        sourceText: c?.source ? SOURCE_TEXT[c.source] ?? c.source : '未设置',
      };
    });
  }

  async updateConfigs(dto: UpdateConfigsDto) {
    for (const it of dto.configs) {
      const dimension = it.dimension ?? 'month';
      const platformId = it.platformId;
      const existing = await this.profitConfigs.findOne({ where: { platformId, dimension } });
      const data = {
        salesGrossTarget: it.salesGrossTarget ?? null,
        salesGrossWarning: it.salesGrossWarning ?? null,
        salesGrossSevere: it.salesGrossSevere ?? null,
        contributionTarget: it.contributionTarget ?? null,
        contributionWarning: it.contributionWarning ?? null,
        contributionSevere: it.contributionSevere ?? null,
        netTarget: it.netTarget ?? null,
        netWarning: it.netWarning ?? null,
        netSevere: it.netSevere ?? null,
        confirmed: 1,
        source: it.source ?? 'manual',
      };
      if (existing) await this.profitConfigs.update(existing.id, data);
      else await this.profitConfigs.save(this.profitConfigs.create({ platformId, dimension, ...data }));
    }
    return { success: true };
  }

  /**
   * 生成建议警戒线（confirmed=0，仅作建议，用户确认后才生效）。
   * - history：过去 3~6 个月实际比率的均值；
   * - product_mix：标准单品模型 × 当前月各产品净销售额占比加权。
   */
  async suggestConfigs(month: string, dto: SuggestConfigsDto, user: AuthenticatedUser) {
    const bufW = (dto.bufferWarning ?? 5) / 100;
    const bufS = (dto.bufferSevere ?? 10) / 100;
    const platforms = await this.platforms.find({ order: { sortOrder: 'ASC' } });
    const visible = platforms.filter((p) => user.platformIds.includes(p.id));

    const result: any[] = [];
    if (dto.method === 'history') {
      const start = this.subMonths(month, 5);
      for (const p of visible) {
        const trend = await this.summary.trend([p.id], start, month, user);
        const withData = trend.filter((t) => t.netRevenue > 0);
        const avg = (f: string) =>
          withData.length ? withData.reduce((a, t) => a + (t[f] ?? 0), 0) / withData.length : null;
        result.push(
          this.buildSuggestion(p, avg('salesGrossMargin'), avg('contributionMargin'), avg('netMargin'), bufW, bufS, withData.length, 'reference'),
        );
      }
    } else {
      // product_mix：标准模型按当前月各规格净销售额占比加权
      const model = await this.standardModels();
      const productProfit = await this.summary.productProfit(month, user);
      for (const p of visible) {
        const rows = model.filter((m) => m.platformId === p.id || m.platformId == null);
        const revBySku = new Map<number, number>();
        for (const pr of productProfit) {
          if (pr.platformId !== p.id) continue;
          const sid = pr.skuId ?? -1;
          revBySku.set(sid, (revBySku.get(sid) ?? 0) + Number(pr.netRevenue ?? 0));
        }
        const totalRev = Array.from(revBySku.values()).reduce((a, b) => a + b, 0);
        let salesSum = 0;
        let contribSum = 0;
        let weightSum = 0;
        for (const m of rows) {
          const rev = revBySku.get(m.skuId) ?? 0;
          const weight = totalRev > 0 ? rev / totalRev : 1 / Math.max(rows.length, 1);
          salesSum += (m.salesGrossMargin ?? 0) * weight;
          contribSum += (m.contributionMargin ?? 0) * weight;
          weightSum += weight;
        }
        const sales = weightSum > 0 ? salesSum / weightSum : null;
        const contrib = weightSum > 0 ? contribSum / weightSum : null;
        result.push(this.buildSuggestion(p, sales, contrib, null, bufW, bufS, revBySku.size, 'suggested'));
      }
    }
    return result;
  }

  private buildSuggestion(
    p: Platform,
    sales: number | null,
    contribution: number | null,
    net: number | null,
    bufW: number,
    bufS: number,
    months: number,
    source: 'reference' | 'suggested',
  ) {
    const clamp = (v: number | null) => (v == null ? null : Math.min(1, Math.max(0, v)));
    const target = (v: number | null) => clamp(v);
    const warning = (v: number | null) => (v == null ? null : clamp(v - bufW));
    const severe = (v: number | null) => (v == null ? null : clamp(v - bufS));
    return {
      platformId: p.id,
      platformName: p.name,
      salesGrossTarget: target(sales),
      salesGrossWarning: warning(sales),
      salesGrossSevere: severe(sales),
      contributionTarget: target(contribution),
      contributionWarning: warning(contribution),
      contributionSevere: severe(contribution),
      netTarget: target(net),
      netWarning: warning(net),
      netSevere: severe(net),
      source,
      sourceText: SOURCE_TEXT[source],
      months,
    };
  }

  /** 各规格的标准单位经济（贡献毛利率/销售毛利率），供产品组合建议使用 */
  private async standardModels() {
    const skus = await this.productSkus.find();
    const standards = await this.productStandards.find();
    const out: any[] = [];
    for (const sku of skus) {
      const list = standards.filter((s) => s.skuId === sku.id);
      const rows = list.length ? list : [{ platformId: null, merchantCoupon: 0, platformFeeRate: 0, logisticsFee: 0, adRate: 0, adCost: 0 } as ProductStandard];
      for (const s of rows) {
        const price = Number(sku.price ?? 0);
        const cost = Number(sku.cost ?? 0);
        const packing = Number(sku.packingCost ?? 0);
        const fee = price * Number(s.platformFeeRate ?? 0);
        const netIncome = price - Number(s.merchantCoupon ?? 0) - fee;
        const salesGross = netIncome - cost - packing;
        const adCost = Number(s.adCost ?? 0) > 0 ? Number(s.adCost) : price * Number(s.adRate ?? 0);
        const contribution = salesGross - Number(s.logisticsFee ?? 0) - adCost;
        out.push({
          skuId: sku.id,
          platformId: s.platformId ?? null,
          salesGrossMargin: netIncome > 0 ? salesGross / netIncome : null,
          contributionMargin: netIncome > 0 ? contribution / netIncome : null,
        });
      }
    }
    return out;
  }

  private subMonths(month: string, delta: number): string {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 - delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { ProductStandard } from '../../database/entities/product-standard.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { JstOrderLine } from '../../database/entities/jst-order-line.entity';
import { SimulationRule } from '../../database/entities/simulation-rule.entity';
import { Simulation } from '../../database/entities/simulation.entity';
import { SimulationItem } from '../../database/entities/simulation-item.entity';
import { Platform } from '../../database/entities/platform.entity';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { SkuPriceVersion } from '../../database/entities/sku-price-version.entity';
import { PlatformFeeTemplate } from '../../database/entities/platform-fee-template.entity';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CreateProductDto, SaveSkuDto, SaveSkuPriceDto, UpdateProductDto } from './dto/product.dto';
import { SaveProductStandardDto } from './dto/product-standard.dto';
import { suggestSkuMatch } from './sku-suggestion.util';
import { CreateRuleDto, UpdateRuleDto } from './dto/rule.dto';
import { CalcSimulationDto } from './dto/calc-simulation.dto';

/** 仅按毛利率警戒线判断（测算不含净利） */
function grossAlertLevel(gm: number, cfg?: ProfitConfig | null): 'normal' | 'warning' | 'severe' {
  if (!cfg) return 'normal';
  const severe = cfg.contributionSevere ?? null;
  const warning = cfg.contributionWarning ?? null;
  if (severe !== null && gm < severe) return 'severe';
  if (warning !== null && gm < warning) return 'warning';
  return 'normal';
}

@Injectable()
export class SimulationService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductSku) private readonly productSkus: Repository<ProductSku>,
    @InjectRepository(ProductStandard) private readonly productStandards: Repository<ProductStandard>,
    @InjectRepository(SkuAlias) private readonly skuAliases: Repository<SkuAlias>,
    @InjectRepository(JstOrderLine) private readonly jstOrderLines: Repository<JstOrderLine>,
    @InjectRepository(SimulationRule) private readonly rules: Repository<SimulationRule>,
    @InjectRepository(Simulation) private readonly simulations: Repository<Simulation>,
    @InjectRepository(SimulationItem) private readonly items: Repository<SimulationItem>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(ProfitConfig) private readonly profitConfigs: Repository<ProfitConfig>,
    @InjectRepository(SkuPriceVersion) private readonly priceVersions: Repository<SkuPriceVersion>,
    @InjectRepository(PlatformFeeTemplate) private readonly feeTemplates: Repository<PlatformFeeTemplate>,
  ) {}

  // ---------- 产品 ----------
  async listProducts(platformId?: number) {
    const products = await this.products.find({ order: { id: 'ASC' } });
    const skus = await this.productSkus.find({ order: { id: 'ASC' } });
    const skuByProduct = new Map<number, ProductSku[]>();
    for (const s of skus) {
      if (!skuByProduct.has(s.productId)) skuByProduct.set(s.productId, []);
      skuByProduct.get(s.productId)!.push(s);
    }
    return products.map((p) => ({ ...p, skus: skuByProduct.get(p.id) ?? [] }));
  }

  async createProduct(dto: CreateProductDto) {
    const product = await this.products.save(
      this.products.create({
        code: dto.code ?? null,
        name: dto.name,
        spec: null,
        cost: 0,
        price: 0,
        packingCost: 0,
        platformId: null,
        status: 1,
      }),
    );
    if (dto.specs?.length) {
      for (const s of dto.specs) {
        await this.productSkus.save(
          this.productSkus.create({
            productId: product.id,
            sku: s.sku,
            name: s.name ?? null,
            conversionFactor: s.conversionFactor ?? 1,
            cost: s.cost ?? 0,
            packingCost: s.packingCost ?? 0,
            processingFee: s.processingFee ?? 0,
            price: s.price ?? 0,
            status: 1,
          }),
        );
      }
    }
    return this.getProduct(product.id);
  }

  async updateProduct(id: number, dto: UpdateProductDto) {
    const p = await this.products.findOne({ where: { id } });
    if (!p) throw new NotFoundException('产品不存在');
    await this.products.update(id, dto);
    return this.getProduct(id);
  }

  async removeProduct(id: number) {
    const p = await this.products.findOne({ where: { id } });
    if (!p) throw new NotFoundException('产品不存在');
    const skus = await this.productSkus.find({ where: { productId: id } });
    for (const s of skus) await this.productStandards.delete({ skuId: s.id });
    await this.productSkus.delete({ productId: id });
    await this.products.delete(id);
    return { success: true };
  }

  /** 新增/更新某个规格 */
  async saveSpec(productId: number, dto: SaveSkuDto) {
    const product = await this.products.findOne({ where: { id: productId } });
    if (!product) throw new NotFoundException('产品不存在');
    const existing = await this.productSkus.findOne({ where: { productId, sku: dto.sku } });
    const data = {
      name: dto.name ?? null,
      conversionFactor: dto.conversionFactor ?? 1,
      cost: dto.cost ?? 0,
      packingCost: dto.packingCost ?? 0,
      processingFee: dto.processingFee ?? 0,
      price: dto.price ?? 0,
    };
    if (existing) await this.productSkus.update(existing.id, data);
    else await this.productSkus.save(this.productSkus.create({ productId, sku: dto.sku, ...data, status: 1 }));
    return this.productSkus.findOne({ where: { productId, sku: dto.sku } });
  }

  /** 保存价格/成本新版本（带生效日期）：不覆盖过去月份，历史利润按当时版本计算 */
  async saveSpecPrice(skuId: number, dto: SaveSkuPriceDto, user?: AuthenticatedUser) {
    const sku = await this.productSkus.findOne({ where: { id: skuId } });
    if (!sku) throw new NotFoundException('规格不存在');

    const platformId = dto.platformId ?? null;
    const effectiveFrom = dto.effectiveFrom;
    const price = dto.price ?? 0;
    const cost = dto.cost ?? 0;
    const packingCost = dto.packingCost ?? 0;
    const processingFee = dto.processingFee ?? 0;

    // 关闭上一版本：同平台、生效日 <= 新生效日的最近一个版本，失效日设为新生效日前一天
    const prevWhere: any = { skuId, platformId: platformId == null ? IsNull() : platformId };
    const prev = await this.priceVersions.findOne({
      where: prevWhere,
      order: { effectiveFrom: 'DESC' },
    });
    if (prev && prev.effectiveFrom <= effectiveFrom) {
      await this.priceVersions.update(prev.id, { effectiveTo: this.dateMinusOneDay(effectiveFrom) });
    }

    const version = await this.priceVersions.save(
      this.priceVersions.create({
        skuId,
        platformId,
        effectiveFrom,
        effectiveTo: null,
        price,
        cost,
        packingCost,
        processingFee,
        changeReason: dto.changeReason ?? null,
        createdBy: user?.userId ?? null,
      }),
    );

    // 同步「今天生效」快照到 product_skus（未来生效的版本不覆盖当前快照）
    const today = new Date().toISOString().slice(0, 10);
    if (effectiveFrom <= today) {
      await this.productSkus.update(skuId, { price, cost, packingCost, processingFee });
    }
    return version;
  }

  /** 某规格的价格/成本历史版本（按生效日期倒序） */
  async listSkuPrices(skuId: number) {
    const versions = await this.priceVersions.find({ where: { skuId }, order: { effectiveFrom: 'DESC' } });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const today = new Date().toISOString().slice(0, 10);
    return versions.map((v) => ({
      ...v,
      platformName: v.platformId != null ? nameMap.get(v.platformId) ?? '' : '通用',
      status: v.effectiveTo != null && v.effectiveTo < today ? '已失效' : '生效中',
    }));
  }

  /** 删除价格/成本版本（纠错用，要求填原因） */
  async removeSkuPrice(versionId: number) {
    const v = await this.priceVersions.findOne({ where: { id: versionId } });
    if (!v) throw new NotFoundException('版本不存在');
    await this.priceVersions.delete(versionId);
    return { success: true };
  }

  private dateMinusOneDay(date: string): string {
    const d = new Date(`${date}T00:00:00`);
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  async removeSpec(skuId: number) {
    const sku = await this.productSkus.findOne({ where: { id: skuId } });
    if (!sku) throw new NotFoundException('规格不存在');
    await this.productStandards.delete({ skuId });
    await this.skuAliases.delete({ skuId });
    await this.productSkus.delete(skuId);
    return { success: true };
  }

  /** 停用/启用规格（历史数据不物理删除） */
  async setSpecStatus(skuId: number, status: number) {
    const sku = await this.productSkus.findOne({ where: { id: skuId } });
    if (!sku) throw new NotFoundException('规格不存在');
    await this.productSkus.update(skuId, { status: status ? 1 : 0 });
    return this.productSkus.findOne({ where: { id: skuId } });
  }

  /** 拆分：把某个规格移动到另一个产品（或新建产品） */
  async moveSpec(skuId: number, targetProductId: number) {
    const sku = await this.productSkus.findOne({ where: { id: skuId } });
    if (!sku) throw new NotFoundException('规格不存在');
    const target = await this.products.findOne({ where: { id: targetProductId } });
    if (!target) throw new NotFoundException('目标产品不存在');
    await this.productSkus.update(skuId, { productId: targetProductId });
    return this.productSkus.findOne({ where: { id: skuId } });
  }

  /** 合并重复产品：把 source 的规格全部移到 target，source 标记停用 */
  async mergeProducts(sourceId: number, targetId: number) {
    const source = await this.products.findOne({ where: { id: sourceId } });
    const target = await this.products.findOne({ where: { id: targetId } });
    if (!source || !target) throw new NotFoundException('产品不存在');
    if (sourceId === targetId) throw new BadRequestException('不能合并到自身');
    await this.productSkus.update({ productId: sourceId }, { productId: targetId });
    await this.products.update(sourceId, { status: 0 });
    return this.getProduct(targetId);
  }

  // ---------- SKU 别名 ----------
  async listSkuAliases() {
    const aliases = await this.skuAliases.find({ order: { id: 'DESC' } });
    const skus = await this.productSkus.find();
    const skuMap = new Map(skus.map((s) => [s.id, s]));
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return aliases.map((a) => ({
      ...a,
      platformName: a.platformId ? nameMap.get(a.platformId) ?? '' : '通用',
      skuCode: a.skuId ? skuMap.get(a.skuId)?.sku ?? '' : '',
      skuName: a.skuId ? skuMap.get(a.skuId)?.name ?? '' : '',
    }));
  }

  /** 聚水潭里尚未映射到内部规格的款号（长数字款号等），供用户确认后映射 */
  async listUnmappedSkus() {
    const rows = await this.jstOrderLines
      .createQueryBuilder('j')
      .select('j.platform_id', 'platformId')
      .addSelect('j.sku', 'sku')
      .addSelect('MAX(j.product_name)', 'productName')
      .addSelect('SUM(j.quantity)', 'quantity')
      .addSelect('COUNT(DISTINCT j.online_order_no)', 'orderCount')
      .where('j.sku IS NOT NULL')
      .groupBy('j.platform_id')
      .addGroupBy('j.sku')
      .getRawMany();
    // 短周期订单的未映射款号也纳入（同一套 sku_aliases 映射，全系统共用）
    const scRows: any[] = await this.dataSource.query(
      `SELECT platform_id AS platformId, sku, MAX(product_name) AS productName,
              SUM(quantity) AS quantity, COUNT(DISTINCT online_order_no) AS orderCount
       FROM short_cycle_orders WHERE voided = 0 AND sku IS NOT NULL
       GROUP BY platform_id, sku`,
    );
    rows.push(...scRows.map((r) => ({ platformId: Number(r.platformId), sku: r.sku, productName: r.productName, quantity: Number(r.quantity ?? 0), orderCount: Number(r.orderCount ?? 0) })));
    // 产品月度（独立数据域）订单的未映射款号也纳入
    const pmRows: any[] = await this.dataSource.query(
      `SELECT platform_id AS platformId, sku, MAX(product_name) AS productName,
              SUM(quantity) AS quantity, COUNT(DISTINCT online_order_no) AS orderCount
       FROM product_monthly_orders WHERE voided = 0 AND sku IS NOT NULL
       GROUP BY platform_id, sku`,
    );
    rows.push(...pmRows.map((r) => ({ platformId: r.platformId != null ? Number(r.platformId) : null, sku: r.sku, productName: r.productName, quantity: Number(r.quantity ?? 0), orderCount: Number(r.orderCount ?? 0) })));

    const skus = await this.productSkus.find();
    const directSet = new Set(skus.map((s) => s.sku.toLowerCase()));
    const aliases = await this.skuAliases.find();
    const aliasSet = new Set(aliases.map((a) => `${a.platformId ?? ''}_${a.platformSku}`));
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));

    return rows
      .filter((r) => {
        const sku = String(r.sku ?? '');
        const pid = r.platformId != null ? Number(r.platformId) : null;
        if (directSet.has(sku.toLowerCase())) return false;
        if (aliasSet.has(`${pid ?? ''}_${sku}`)) return false;
        return true;
      })
      .map((r) => ({
        platformId: r.platformId != null ? Number(r.platformId) : null,
        platformName: r.platformId != null ? nameMap.get(Number(r.platformId)) ?? '' : '',
        sku: r.sku,
        productName: r.productName,
        quantity: Number(r.quantity ?? 0),
        orderCount: Number(r.orderCount ?? 0),
      }));
  }

  /** 抖音待映射诊断：列出抖音所有未映射款号（含月份/批次/候选），用于诊断「为何反复未映射」 */
  async douyinDiagnosis() {
    const platforms = await this.platforms.find();
    const douyin = platforms.find((p) => p.code === 'douyin' || p.name === '抖音');
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));

    const rows: any[] = await this.dataSource.query(
      `SELECT platform_id, sku, MAX(product_name) AS productName,
              SUM(quantity) AS quantity, COUNT(DISTINCT online_order_no) AS orderCount,
              ROUND(SUM(seller_received),2) AS seller,
              GROUP_CONCAT(DISTINCT SUBSTR(COALESCE(NULLIF(order_time,''), NULLIF(ship_date,'')),1,7)) AS months,
              GROUP_CONCAT(DISTINCT batch_id) AS batchIds,
              COUNT(DISTINCT SUBSTR(COALESCE(NULLIF(order_time,''), NULLIF(ship_date,'')),1,7)) AS monthCount
       FROM jst_order_lines
       WHERE platform_id = ? AND sku IS NOT NULL
       GROUP BY platform_id, sku`,
      [douyin?.id ?? 0],
    );

    const skus = await this.productSkus.find();
    const products = await this.products.find();
    const productNameMap = new Map(products.map((p) => [p.id, p.name]));
    const specList = skus.map((s) => ({ id: s.id, sku: s.sku, name: s.name, productId: s.productId, productName: productNameMap.get(s.productId) ?? '' }));
    const aliases = await this.skuAliases.find();
    const directSet = new Set(skus.map((s) => s.sku.toLowerCase()));
    const aliasSet = new Set(aliases.map((a) => `${a.platformId ?? ''}_${a.platformSku}`));
    const ignoredSet = new Set(aliases.filter((a) => a.status === 'ignored').map((a) => `${a.platformId ?? ''}_${a.platformSku}`));

    const unmapped = rows.filter((r) => {
      const sku = String(r.sku ?? '').toLowerCase();
      const pid = r.platform_id != null ? Number(r.platform_id) : null;
      if (directSet.has(sku)) return false;
      if (aliasSet.has(`${pid ?? ''}_${r.sku}`)) return false;
      return true;
    });

    return {
      platformId: douyin?.id ?? null,
      platformName: douyin?.name ?? '抖音',
      total: unmapped.length,
      items: unmapped.map((r) => ({
        sku: r.sku,
        productName: r.productName,
        quantity: Number(r.quantity ?? 0),
        orderCount: Number(r.orderCount ?? 0),
        seller: Number(r.seller ?? 0),
        months: r.months ? String(r.months).split(',').filter(Boolean) : [],
        monthCount: Number(r.monthCount ?? 0),
        batchIds: r.batchIds ? String(r.batchIds).split(',').filter(Boolean) : [],
        ignored: ignoredSet.has(`${r.platform_id ?? ''}_${r.sku}`),
        matches: suggestSkuMatch(String(r.productName ?? ''), specList),
      })),
    };
  }

  async saveSkuAlias(dto: { platformId?: number | null; platformSku: string; skuId: number }) {
    const sku = await this.productSkus.findOne({ where: { id: dto.skuId } });
    if (!sku) throw new NotFoundException('规格不存在');
    const platformId = dto.platformId ?? null;
    const where: any = { platformId: platformId == null ? IsNull() : platformId, platformSku: dto.platformSku };
    const existing = await this.skuAliases.findOne({ where });
    if (existing) {
      await this.skuAliases.update(existing.id, { skuId: dto.skuId, productId: sku.productId });
    } else {
      await this.skuAliases.save(
        this.skuAliases.create({
          platformId,
          platformSku: dto.platformSku,
          skuId: dto.skuId,
          productId: sku.productId,
          platformProductName: null,
        }),
      );
    }
    // 映射保存后，同步重新归类「产品分析（独立数据域）」里该款号的未映射订单，避免结果表仍挂在「待确认/未映射」
    if (platformId == null) {
      await this.dataSource.query(`UPDATE product_monthly_orders SET product_id = ? WHERE product_id IS NULL AND sku = ?`, [sku.productId, dto.platformSku]);
    } else {
      await this.dataSource.query(`UPDATE product_monthly_orders SET product_id = ? WHERE product_id IS NULL AND sku = ? AND platform_id = ?`, [sku.productId, dto.platformSku, platformId]);
    }
    return this.skuAliases.findOne({ where });
  }

  async removeSkuAlias(id: number) {
    await this.skuAliases.delete(id);
    return { success: true };
  }

  /** 未归类商品（按商品名，含无款号/款号未映射），供「待处理商品映射」队列 */
  async listUnmappedProducts() {
    // 只针对「无款号」的商品行（sku IS NULL）：只能按商品名归入标准产品大类（SKU 待补充）
    const rows = await this.jstOrderLines
      .createQueryBuilder('j')
      .select('j.platform_id', 'platformId')
      .addSelect('MAX(j.product_name)', 'productName')
      .addSelect('SUM(j.quantity)', 'quantity')
      .addSelect('COUNT(DISTINCT j.online_order_no)', 'orderCount')
      .addSelect('ROUND(SUM(j.seller_received),2)', 'seller')
      .where('j.sku IS NULL')
      .groupBy('j.platform_id')
      .addGroupBy('j.product_name')
      .getRawMany();

    const products = await this.products.find();
    const skus = await this.productSkus.find();
    const productNameMap = new Map(products.map((p) => [p.id, p.name]));
    const specList = skus.map((s) => ({ id: s.id, sku: s.sku, name: s.name, productId: s.productId, productName: productNameMap.get(s.productId) ?? '' }));
    const aliases = await this.skuAliases.find();
    const nameAliasSet = new Set(aliases.filter((a) => a.platformProductName).map((a) => `${a.platformId ?? ''}_${a.platformProductName}`));
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));

    return rows
      .filter((r) => {
        const pid = r.platformId != null ? Number(r.platformId) : null;
        const pname = String(r.productName ?? '');
        // 已通过商品名映射的不再列为待处理
        if (pname && nameAliasSet.has(`${pid ?? ''}_${pname}`)) return false;
        return true;
      })
      .map((r) => {
        const pname = String(r.productName ?? '');
        const matches = suggestSkuMatch(pname, specList);
        return {
          platformId: r.platformId != null ? Number(r.platformId) : null,
          platformName: r.platformId != null ? nameMap.get(Number(r.platformId)) ?? '' : '',
          productName: pname,
          sku: null,
          quantity: Number(r.quantity ?? 0),
          orderCount: Number(r.orderCount ?? 0),
          seller: Number(r.seller ?? 0),
          matches,
        };
      })
      .filter((r) => r.productName);
  }

  /** 产品级映射：商品名 → 标准产品（SKU 待补充），沉淀为长期别名规则 */
  async saveProductAlias(dto: { platformId?: number | null; productName: string; productId: number }) {
    const product = await this.products.findOne({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('产品不存在');
    const platformId = dto.platformId ?? null;
    const where: any = { platformId: platformId == null ? IsNull() : platformId, platformProductName: dto.productName };
    const existing = await this.skuAliases.findOne({ where });
    if (existing) {
      await this.skuAliases.update(existing.id, { productId: dto.productId, skuId: null, status: 'mapped' });
    } else {
      await this.skuAliases.save(
        this.skuAliases.create({ platformId, platformSku: `name:${dto.productName}`, platformProductName: dto.productName, productId: dto.productId, skuId: null, status: 'mapped' }),
      );
    }
    return { success: true };
  }

  /** 标记某聚水潭款号为「忽略」（无需映射，不进入产品分析） */
  async ignoreSku(dto: { platformId?: number | null; platformSku: string; reason?: string }) {
    const platformId = dto.platformId ?? null;
    const where: any = { platformId: platformId == null ? IsNull() : platformId, platformSku: dto.platformSku };
    const existing = await this.skuAliases.findOne({ where });
    if (existing) {
      await this.skuAliases.update(existing.id, { skuId: null, productId: null, status: 'ignored', ignoreReason: dto.reason ?? null });
    } else {
      await this.skuAliases.save(
        this.skuAliases.create({ platformId, platformSku: dto.platformSku, skuId: null, productId: null, status: 'ignored', ignoreReason: dto.reason ?? null }),
      );
    }
    return this.skuAliases.findOne({ where });
  }

  /** 自动识别候选：按 核心品类+系列关键词+规格 给未映射款号生成候选，不直接保存 */
  async suggestSkuAliases() {
    const unmapped = await this.listUnmappedSkus();
    const skus = await this.productSkus.find();
    const products = await this.products.find();
    const productNameMap = new Map(products.map((p) => [p.id, p.name]));
    const specList = skus.map((s) => ({
      id: s.id,
      sku: s.sku,
      name: s.name,
      productId: s.productId,
      productName: productNameMap.get(s.productId) ?? '',
    }));

    return unmapped
      .map((u) => ({
        platformId: u.platformId,
        platformName: u.platformName,
        sku: u.sku,
        productName: u.productName,
        quantity: u.quantity,
        orderCount: u.orderCount,
        matches: suggestSkuMatch(u.productName || u.sku, specList),
      }))
      .filter((r) => r.matches.length > 0);
  }

  private async getProduct(id: number) {
    const product = await this.products.findOne({ where: { id } });
    const skus = await this.productSkus.find({ where: { productId: id }, order: { id: 'ASC' } });
    return { ...product, skus };
  }

  /** 单品标准利润模型：每个规格 × 平台（或通用）算一套标准单位经济。viewDate 指定查看日期的价格/成本版本 */
  async productModel(viewDate?: string) {
    const products = await this.products.find({ order: { id: 'ASC' } });
    const skus = await this.productSkus.find({ order: { id: 'ASC' } });
    const standards = await this.productStandards.find();
    const platforms = await this.platforms.find();
    const platformMap = new Map(platforms.map((p) => [p.id, p.name]));
    const productMap = new Map(products.map((p) => [p.id, p]));

    const stdBySku = new Map<number, ProductStandard[]>();
    for (const s of standards) {
      if (!stdBySku.has(s.skuId)) stdBySku.set(s.skuId, []);
      stdBySku.get(s.skuId)!.push(s);
    }

    // 价格/成本版本：默认今天生效，可指定 viewDate 查看历史
    const asOf = viewDate || new Date().toISOString().slice(0, 10);
    const priceMap = await this.buildPriceMap(asOf);

    const rows: any[] = [];
    for (const sku of skus) {
      const product = productMap.get(sku.productId) ?? null;
      const list = stdBySku.get(sku.id) ?? [];
      const ver = priceMap.get(sku.id);
      const price = ver ? Number(ver.price ?? 0) : Number(sku.price ?? 0);
      const cost = ver ? Number(ver.cost ?? 0) : Number(sku.cost ?? 0);
      const packingCost = ver ? Number(ver.packingCost ?? 0) : Number(sku.packingCost ?? 0);
      const processingFee = ver ? Number(ver.processingFee ?? 0) : Number(sku.processingFee ?? 0);
      if (!list.length) {
        rows.push(this.buildModelRow(sku, product, { platformId: null, merchantCoupon: 0, platformFeeRate: 0, logisticsFee: 0, adRate: 0, adCost: 0 } as ProductStandard, platformMap, price, cost, packingCost, processingFee));
        continue;
      }
      for (const s of list) {
        rows.push(this.buildModelRow(sku, product, s, platformMap, price, cost, packingCost, processingFee));
      }
    }
    return rows;
  }

  /** 价格/成本版本解析：按 skuId 取 asOf 生效的通用版本（无版本返回 null） */
  private async buildPriceMap(asOf: string): Promise<Map<number, SkuPriceVersion>> {
    const versions = await this.priceVersions.find({ order: { effectiveFrom: 'ASC' } });
    const bySku = new Map<number, SkuPriceVersion[]>();
    for (const v of versions) {
      if (!bySku.has(v.skuId)) bySku.set(v.skuId, []);
      bySku.get(v.skuId)!.push(v);
    }
    const result = new Map<number, SkuPriceVersion>();
    for (const [skuId, list] of bySku) {
      const active = list.filter((v) => v.effectiveFrom <= asOf && (v.effectiveTo == null || v.effectiveTo >= asOf));
      const general = active.filter((v) => v.platformId == null);
      if (general.length) result.set(skuId, general[general.length - 1]);
    }
    return result;
  }

  async saveProductStandard(skuId: number, dto: SaveProductStandardDto) {
    const sku = await this.productSkus.findOne({ where: { id: skuId } });
    if (!sku) throw new NotFoundException('规格不存在');
    const platformId = dto.platformId ?? null;
    const where: any = { skuId, platformId: platformId == null ? IsNull() : platformId };
    const data = {
      merchantCoupon: dto.merchantCoupon ?? 0,
      platformFeeRate: dto.platformFeeRate ?? 0,
      logisticsFee: dto.logisticsFee ?? 0,
      adRate: dto.adRate ?? 0,
      adCost: dto.adCost ?? 0,
    };
    const existing = await this.productStandards.findOne({ where });
    if (existing) {
      await this.productStandards.update(existing.id, data);
    } else {
      await this.productStandards.save(this.productStandards.create({ skuId, platformId, ...data }));
    }
    return this.productStandards.findOne({ where });
  }

  /**
   * 计算一条标准单位经济模型（公式见需求 5.2）：
   * 标准到手收入 = 标准售价 - 商家承担优惠 - 预计平台扣费
   * 标准销售毛利 = 标准到手收入 - 规格产品成本 - 包材成本
   * 标准贡献毛利 = 标准销售毛利 - 预计物流及操作费 - 预计投流成本
   */
  private buildModelRow(
    sku: ProductSku,
    product: Product | null,
    std: ProductStandard,
    platformMap: Map<number, string>,
    price = Number(sku.price ?? 0),
    cost = Number(sku.cost ?? 0),
    packingCost = Number(sku.packingCost ?? 0),
    processingFee = Number(sku.processingFee ?? 0),
  ) {
    const merchantCoupon = Number(std.merchantCoupon ?? 0);
    const platformFeeRate = Number(std.platformFeeRate ?? 0);
    const logisticsFee = Number(std.logisticsFee ?? 0);
    const adRate = Number(std.adRate ?? 0);
    const adCostAbs = Number(std.adCost ?? 0);

    const platformFee = price * platformFeeRate;
    const netIncome = price - merchantCoupon - platformFee;
    const salesGross = netIncome - cost - processingFee - packingCost;
    const adCost = adCostAbs > 0 ? adCostAbs : price * adRate;
    const contribution = salesGross - logisticsFee - adCost;

    const denom = 1 - platformFeeRate - adRate;
    const breakEvenPrice =
      denom > 0 ? (cost + processingFee + packingCost + logisticsFee + adCostAbs + merchantCoupon) / denom : null;
    const breakEvenAdRate = price > 0 ? Math.max(0, (salesGross - logisticsFee) / price) : null;
    const breakEvenRoas = breakEvenAdRate != null && breakEvenAdRate > 0 ? 1 / breakEvenAdRate : null;

    return {
      skuId: sku.id,
      productId: sku.productId,
      name: product?.name ?? '',
      sku: sku.sku,
      spec: sku.name,
      conversionFactor: sku.conversionFactor,
      platformId: std.platformId ?? null,
      platformName: std.platformId != null ? platformMap.get(std.platformId) ?? '' : '通用',
      price,
      cost,
      processingFee,
      packingCost,
      merchantCoupon,
      platformFeeRate,
      logisticsFee,
      adRate,
      adCost,
      platformFee,
      netIncome,
      salesGross,
      contribution,
      salesGrossMargin: netIncome > 0 ? salesGross / netIncome : null,
      contributionMargin: netIncome > 0 ? contribution / netIncome : null,
      breakEvenPrice,
      breakEvenAdRate,
      breakEvenRoas,
    };
  }

  // ---------- 规则 ----------
  async listRules() {
    const rules = await this.rules.find({ order: { id: 'DESC' } });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return rules.map((r) => ({ ...r, platformName: nameMap.get(r.platformId) ?? '' }));
  }

  async createRule(dto: CreateRuleDto, user: AuthenticatedUser) {
    return this.rules.save(
      this.rules.create({
        name: dto.name,
        platformId: dto.platformId,
        commissionRate: dto.commissionRate ?? 0,
        adRate: dto.adRate ?? 0,
        logisticsFee: dto.logisticsFee ?? 0,
        discount: dto.discount ?? 1,
        otherFee: dto.otherFee ?? 0,
        shopCoupon: dto.shopCoupon ?? 0,
        platformCoupon: dto.platformCoupon ?? 0,
        platformSubsidyRate: dto.platformSubsidyRate ?? 0,
        techServiceRate: dto.techServiceRate ?? 0,
        giftCost: dto.giftCost ?? 0,
        packingFee: dto.packingFee ?? 0,
        extra: dto.extra ?? null,
        createdBy: user.userId,
      }),
    );
  }

  async updateRule(id: number, dto: UpdateRuleDto) {
    const rule = await this.rules.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('规则不存在');
    await this.rules.update(id, { ...dto, extra: dto.extra ?? rule.extra });
    return this.rules.findOne({ where: { id } });
  }

  async removeRule(id: number) {
    const rule = await this.rules.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('规则不存在');
    await this.rules.delete(id);
    return { success: true };
  }

  // ---------- 平台费用模板 ----------
  async listFeeTemplates(platformId?: number) {
    const where = platformId ? { platformId } : {};
    const list = await this.feeTemplates.find({ where, order: { id: 'ASC' } });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return list.map((t) => ({ ...t, platformName: nameMap.get(t.platformId) ?? '' }));
  }

  async saveFeeTemplate(dto: {
    id?: number;
    platformId: number;
    name: string;
    calcType: string;
    rate?: number;
    amount?: number;
    base?: string;
    enabled?: number;
    effectiveFrom?: string;
    effectiveTo?: string;
    note?: string;
    extra?: string;
  }) {
    const data = {
      platformId: dto.platformId,
      name: dto.name,
      calcType: dto.calcType ?? 'percent_trade',
      rate: dto.rate ?? 0,
      amount: dto.amount ?? 0,
      base: dto.base ?? null,
      enabled: dto.enabled ?? 1,
      effectiveFrom: dto.effectiveFrom ?? null,
      effectiveTo: dto.effectiveTo ?? null,
      note: dto.note ?? null,
      extra: dto.extra ?? null,
    };
    if (dto.id) {
      await this.feeTemplates.update(dto.id, data);
      return this.feeTemplates.findOne({ where: { id: dto.id } });
    }
    return this.feeTemplates.save(this.feeTemplates.create(data));
  }

  async removeFeeTemplate(id: number) {
    await this.feeTemplates.delete(id);
    return { success: true };
  }

  /** 某平台当前生效的费用模板（按日期 + 启用） */
  async effectiveFeeTemplates(platformId: number, date?: string) {
    const asOf = date || new Date().toISOString().slice(0, 10);
    const list = await this.feeTemplates.find({ where: { platformId, enabled: 1 }, order: { id: 'ASC' } });
    return list.filter(
      (t) =>
        (t.effectiveFrom == null || t.effectiveFrom <= asOf) &&
        (t.effectiveTo == null || t.effectiveTo >= asOf),
    );
  }

  // ---------- 测算 ----------
  async calc(dto: CalcSimulationDto, user: AuthenticatedUser) {
    const platform = await this.platforms.findOne({ where: { id: dto.platformId } });
    if (!platform) throw new NotFoundException('平台不存在');

    const rule = dto.ruleId ? await this.rules.findOne({ where: { id: dto.ruleId } }) : null;
    if (dto.ruleId && !rule) throw new NotFoundException('规则不存在');

    const skuIds = dto.items.map((i) => i.skuId);
    const skus = await this.productSkus.findBy({ id: In(skuIds) });
    const skuMap = new Map(skus.map((s) => [s.id, s]));

    const config = await this.profitConfigs.findOne({
      where: { platformId: platform.id, dimension: 'month' },
    });

    const isTmall = platform.code === 'tmall';
    const r = this.ruleParams(rule);
    const tmall = isTmall ? this.tmallParams(dto, rule) : null;

    // 价格/成本：默认活动日期/今天生效的版本
    const asOf = dto.activityDate || new Date().toISOString().slice(0, 10);
    const priceMap = await this.buildPriceMap(asOf);
    // 费用项优先级：本次测算临时费用 > 方案模板 feeItems > 平台费用库当前生效模板。
    // 同一批费用只用其中一个来源，避免平台费用库与方案模板重复扣除。
    const enabledOnly = (arr?: any[]) => (arr ?? []).filter((x) => (x?.enabled ?? 1) !== 0);
    const dtoFeeItems = enabledOnly(dto.feeItems);
    const ruleFeeItems = enabledOnly((rule?.extra as any)?.feeItems);
    let feeTemplates: any[];
    let feeSource: 'calc' | 'rule' | 'library';
    if (dtoFeeItems.length) {
      feeTemplates = dtoFeeItems;
      feeSource = 'calc';
    } else if (ruleFeeItems.length) {
      feeTemplates = ruleFeeItems;
      feeSource = 'rule';
    } else {
      feeTemplates = await this.effectiveFeeTemplates(platform.id, asOf);
      feeSource = 'library';
    }

    let totalNetIncome = 0;
    let totalSalesGross = 0;
    let totalContribution = 0;
    let totalCost = 0;

    const itemResults: any[] = dto.items.map((item) => {
      const p = skuMap.get(item.skuId);
      if (!p) throw new BadRequestException(`规格 ${item.skuId} 不存在`);
      const qty = item.quantity ?? 1;
      const ver = priceMap.get(item.skuId);
      const price = ver ? Number(ver.price ?? 0) : Number(p.price ?? 0);
      const cost = ver ? Number(ver.cost ?? 0) : Number(p.cost ?? 0);
      const packingCost = ver ? Number(ver.packingCost ?? 0) : Number(p.packingCost ?? 0);
      const processingFee = ver ? Number(ver.processingFee ?? 0) : Number(p.processingFee ?? 0);
      const res = isTmall
        ? this.calcTmallItem(p, qty, tmall!, price, cost, packingCost, processingFee, feeTemplates)
        : this.calcGenericItem(p, qty, r, price, cost, packingCost, processingFee, feeTemplates);
      totalNetIncome += res.netIncome;
      totalSalesGross += res.salesGross;
      totalContribution += res.contribution;
      totalCost += res.cost;
      return res;
    });

    const salesGrossMargin = totalNetIncome > 0 ? totalSalesGross / totalNetIncome : 0;
    const contributionMargin = totalNetIncome > 0 ? totalContribution / totalNetIncome : 0;
    const totalAlertLevel = grossAlertLevel(contributionMargin, config);

    const sim = await this.simulations.save(
      this.simulations.create({
        name: dto.name || `${platform.name}测算 ${new Date().toISOString().slice(0, 10)}`,
        platformId: platform.id,
        ruleId: rule?.id ?? null,
        ruleSnapshot: isTmall ? { formula: 'tmall', ...tmall } : r,
        totalRevenue: this.r2(totalNetIncome),
        totalCost: this.r2(totalCost),
        totalGrossProfit: this.r2(totalContribution),
        totalGrossMargin: this.r4(contributionMargin),
        alertLevel: totalAlertLevel,
        createdBy: user.userId,
      }),
    );
    await this.items.save(
      itemResults.map((it) =>
        this.items.create({
          simulationId: sim.id,
          productId: it.skuId,
          productName: it.productName,
          spec: it.spec,
          quantity: it.quantity,
          cost: this.r2(it.unitCost),
          price: this.r2(it.tagPrice),
          revenue: this.r2(it.netIncome),
          grossProfit: this.r2(it.contribution),
          grossMargin: this.r4(it.contributionMargin),
          alertLevel: it.alertLevel,
          detail: it.detail ?? null,
        }),
      ),
    );

    return {
      id: sim.id,
      name: sim.name,
      platform: { id: platform.id, code: platform.code, name: platform.name },
      formula: isTmall ? 'tmall' : 'generic',
      params: isTmall ? tmall : r,
      grossLine: config?.contributionWarning ?? null,
      totalNetIncome: this.r2(totalNetIncome),
      totalSalesGross: this.r2(totalSalesGross),
      totalContribution: this.r2(totalContribution),
      totalCost: this.r2(totalCost),
      salesGrossMargin: this.r4(salesGrossMargin),
      contributionMargin: this.r4(contributionMargin),
      alertLevel: totalAlertLevel,
      feeTemplates,
      feeSource,
      items: itemResults,
    };
  }

  private ruleParams(rule: SimulationRule | null) {
    return {
      commissionRate: rule?.commissionRate ?? 0,
      adRate: rule?.adRate ?? 0,
      logisticsFee: rule?.logisticsFee ?? 0,
      discount: rule?.discount ?? 1,
      otherFee: rule?.otherFee ?? 0,
      shopCoupon: rule?.shopCoupon ?? 0,
      platformCoupon: rule?.platformCoupon ?? 0,
      platformSubsidyRate: rule?.platformSubsidyRate ?? 0,
      techServiceRate: rule?.techServiceRate ?? 0,
      giftCost: rule?.giftCost ?? 0,
      packingFee: rule?.packingFee ?? 0,
      extra: rule?.extra ?? null,
    };
  }

  private tmallParams(dto: CalcSimulationDto, rule: SimulationRule | null) {
    const ex = (rule?.extra as any)?.tmall ?? {};
    return {
      discount: dto.discount ?? ex.discount ?? rule?.discount ?? 1,
      followCoupon: dto.followCoupon ?? ex.followCoupon ?? 0,
      fullReductionAmount: dto.fullReductionAmount ?? ex.fullReductionAmount ?? 0,
      fullReductionThreshold: dto.fullReductionThreshold ?? ex.fullReductionThreshold ?? 0,
      taobaoCoinsRate: dto.taobaoCoinsRate ?? ex.taobaoCoinsRate ?? 0,
      growthServiceFee: dto.growthServiceFee ?? ex.growthServiceFee ?? 0,
      commissionRate: dto.commissionRate ?? rule?.commissionRate ?? ex.commissionRate ?? 0.04,
      installmentRate: dto.installmentRate ?? ex.installmentRate ?? 0.018,
      pointsRate: dto.pointsRate ?? ex.pointsRate ?? 0.005,
      yitaoRate: dto.yitaoRate ?? ex.yitaoRate ?? 0.015,
      baseSoftwareRate: dto.baseSoftwareRate ?? ex.baseSoftwareRate ?? 0.006,
      logisticsFee: dto.logisticsFee ?? rule?.logisticsFee ?? ex.logisticsFee ?? 0,
      adCost: dto.adCost ?? ex.adCost ?? 0,
      adRate: dto.adRate ?? rule?.adRate ?? ex.adRate ?? 0,
    };
  }

  /** 天猫公式（正式公式版本 1）：标价 → 折后 → 关注券 → 满减分摊 → 淘金币 → 买家实付 → 平台费 → 实际到手。
   * 内置平台费（佣金/分期/积分/一淘/软件）已含在公式中；feeItems 作为「额外平台费用」追加，不与内置项重复扣除。 */
  private calcTmallItem(
    p: ProductSku,
    qty: number,
    t: any,
    price = Number(p.price ?? 0),
    cost = Number(p.cost ?? 0),
    packingCost = Number(p.packingCost ?? 0),
    processingFee = Number(p.processingFee ?? 0),
    feeItems?: Array<{ calcType?: string; rate?: number; amount?: number; base?: string; name?: string }>,
  ) {
    const tagPrice = price;
    const unitCost = cost + processingFee + packingCost;

    const discounted = tagPrice * t.discount;
    const afterCoupon = Math.max(0, discounted - t.followCoupon);
    const fullReduction = t.fullReductionThreshold > 0 ? t.fullReductionAmount * (afterCoupon / t.fullReductionThreshold) : 0;
    const afterFullReduction = Math.max(0, afterCoupon - fullReduction);
    const taobaoCoins = tagPrice * t.taobaoCoinsRate;
    const buyerPay = Math.max(0, afterFullReduction - taobaoCoins);

    const commission = buyerPay * t.commissionRate;
    const installment = buyerPay * t.installmentRate;
    const points = buyerPay * t.pointsRate;
    const yitao = buyerPay * t.yitaoRate;
    const baseSoftware = buyerPay * t.baseSoftwareRate;
    const builtInFees = commission + installment + points + yitao + baseSoftware + t.growthServiceFee;

    // 额外平台费用（方案/费用库里、天猫公式之外的临时费用）
    const extraFeeResult = feeItems && feeItems.length
      ? this.calcTemplateFees(feeItems, discounted, buyerPay, 1, qty)
      : { total: 0, details: [] as any[] };
    const platformFees = builtInFees + extraFeeResult.total;
    const netIncome = buyerPay - platformFees;
    const receivedRate = tagPrice > 0 ? netIncome / tagPrice : null;

    const logistics = t.logisticsFee ?? 0;
    const ad = t.adCost > 0 ? t.adCost : (t.adRate ?? 0) * tagPrice;
    const salesGross = netIncome - unitCost;
    const contribution = salesGross - logistics - ad;
    const salesGrossMargin = netIncome > 0 ? salesGross / netIncome : 0;
    const contributionMargin = netIncome > 0 ? contribution / netIncome : 0;

    const feeDetails = [
      { name: '天猫佣金', calcType: 'percent_paid', rate: t.commissionRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(buyerPay), fee: this.r2(commission) },
      { name: '分期服务费', calcType: 'percent_paid', rate: t.installmentRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(buyerPay), fee: this.r2(installment) },
      { name: '天猫积分', calcType: 'percent_paid', rate: t.pointsRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(buyerPay), fee: this.r2(points) },
      { name: '一淘返现', calcType: 'percent_paid', rate: t.yitaoRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(buyerPay), fee: this.r2(yitao) },
      { name: '基础软件服务费', calcType: 'percent_paid', rate: t.baseSoftwareRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(buyerPay), fee: this.r2(baseSoftware) },
      { name: '成长服务费', calcType: 'fixed', rate: null, amount: t.growthServiceFee, baseLabel: '一次性', baseAmount: 0, fee: this.r2(t.growthServiceFee) },
      ...extraFeeResult.details,
    ];

    const steps = [
      { label: '标价', type: 'money', value: this.r2(tagPrice), formula: `${this.r2(tagPrice)}` },
      { label: '大促折后', type: 'money', value: this.r2(discounted), formula: `${this.r2(tagPrice)} × ${t.discount}` },
      { label: '减关注券', type: 'money', value: this.r2(afterCoupon), formula: `${this.r2(discounted)} − ${t.followCoupon}` },
      { label: '满减分摊', type: 'money', value: this.r2(-fullReduction), formula: `${t.fullReductionAmount} × (${this.r2(afterCoupon)} / ${t.fullReductionThreshold})` },
      { label: '淘金币抵扣', type: 'money', value: this.r2(-taobaoCoins), formula: `${this.r2(tagPrice)} × ${t.taobaoCoinsRate}` },
      { label: '买家实付', type: 'money', value: this.r2(buyerPay), formula: `${this.r2(afterFullReduction)} − ${this.r2(taobaoCoins)}` },
      { label: '天猫佣金', type: 'money', value: this.r2(-commission), formula: `${this.r2(buyerPay)} × ${t.commissionRate}` },
      { label: '分期服务费', type: 'money', value: this.r2(-installment), formula: `${this.r2(buyerPay)} × ${t.installmentRate}` },
      { label: '天猫积分', type: 'money', value: this.r2(-points), formula: `${this.r2(buyerPay)} × ${t.pointsRate}` },
      { label: '一淘返现', type: 'money', value: this.r2(-yitao), formula: `${this.r2(buyerPay)} × ${t.yitaoRate}` },
      { label: '基础软件服务费', type: 'money', value: this.r2(-baseSoftware), formula: `${this.r2(buyerPay)} × ${t.baseSoftwareRate}` },
      { label: '成长服务费', type: 'money', value: this.r2(-t.growthServiceFee), formula: `${t.growthServiceFee}` },
      ...extraFeeResult.details.map((d) => ({
        label: `额外费用·${d.name}`,
        type: 'money',
        value: this.r2(-d.fee),
        formula: d.calcType?.includes('percent') ? `${this.r2(d.baseAmount)} × ${d.rate}` : `${d.amount}`,
      })),
      { label: '实际到手', type: 'money', value: this.r2(netIncome), formula: `${this.r2(buyerPay)} − ${this.r2(platformFees)}` },
      { label: '到手率', type: 'rate', value: receivedRate == null ? null : this.r4(receivedRate), formula: `${this.r2(netIncome)} / ${this.r2(tagPrice)}` },
    ];

    return {
      skuId: p.id,
      productName: p.sku,
      spec: p.name,
      quantity: qty,
      tagPrice: this.r2(tagPrice),
      unitCost: this.r2(unitCost),
      buyerPay: this.r2(buyerPay),
      platformFees: this.r2(platformFees),
      netIncome: this.r2(netIncome),
      receivedRate,
      salesGross: this.r2(salesGross * qty),
      contribution: this.r2(contribution * qty),
      cost: this.r2(unitCost * qty),
      salesGrossMargin,
      contributionMargin,
      alertLevel: 'normal',
      feeDetails,
      detail: { formula: 'tmall', params: t, steps },
    };
  }

  /** 通用公式（其他平台）：保持原有测算口径；有费用项时用费用项算平台费，否则回退佣金+技术服务费 */
  private calcGenericItem(
    p: ProductSku,
    qty: number,
    r: any,
    price = Number(p.price ?? 0),
    cost = Number(p.cost ?? 0),
    packingCost = Number(p.packingCost ?? 0),
    processingFee = Number(p.processingFee ?? 0),
    feeTemplates?: Array<{ calcType?: string; rate?: number; amount?: number; base?: string; name?: string }>,
  ) {
    const tagPrice = price;
    const unitCost = cost + processingFee + packingCost;
    const discountedPrice = tagPrice * r.discount;
    const consumerPay = Math.max(0, discountedPrice - r.shopCoupon - r.platformCoupon);
    const commission = consumerPay * r.commissionRate;
    const techService = consumerPay * r.techServiceRate;
    // 平台费：优先用费用项（按成交/实付/每单/每件/一次性），否则用方案模板的佣金+技术服务费
    const feeResult =
      feeTemplates && feeTemplates.length
        ? this.calcTemplateFees(feeTemplates, discountedPrice, consumerPay, 1, qty)
        : null;
    const platformFees = feeResult ? feeResult.total : commission + techService;
    const feeDetails = feeResult
      ? feeResult.details
      : [
          { name: '平台佣金', calcType: 'percent_paid', rate: r.commissionRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(consumerPay), fee: this.r2(commission) },
          { name: '技术服务费', calcType: 'percent_paid', rate: r.techServiceRate, amount: null, baseLabel: '实付金额', baseAmount: this.r2(consumerPay), fee: this.r2(techService) },
        ];
    const netIncome = consumerPay - platformFees;
    const logistics = r.logisticsFee ?? 0;
    const ad = (r.adRate ?? 0) * consumerPay;
    const packing = r.packingFee ?? 0;
    const other = r.otherFee ?? 0;
    const salesGross = netIncome - unitCost - packing;
    const contribution = salesGross - logistics - ad - other;
    const salesGrossMargin = netIncome > 0 ? salesGross / netIncome : 0;
    const contributionMargin = netIncome > 0 ? contribution / netIncome : 0;

    return {
      skuId: p.id,
      productName: p.sku,
      spec: p.name,
      quantity: qty,
      tagPrice: this.r2(tagPrice),
      unitCost: this.r2(unitCost),
      buyerPay: this.r2(consumerPay),
      platformFees: this.r2(platformFees),
      netIncome: this.r2(netIncome),
      receivedRate: tagPrice > 0 ? netIncome / tagPrice : null,
      salesGross: this.r2(salesGross * qty),
      contribution: this.r2(contribution * qty),
      cost: this.r2(unitCost * qty),
      salesGrossMargin,
      contributionMargin,
      alertLevel: 'normal',
      feeDetails,
      detail: null,
    };
  }

  /** 按平台费用库/方案费用项计算平台费合计，返回每项费用的计算过程与扣费金额 */
  private calcTemplateFees(
    templates: Array<{ calcType?: string; rate?: number; amount?: number; base?: string; name?: string }>,
    tradeAmount: number,
    paidAmount: number,
    orderCount: number,
    itemCount: number,
  ): { total: number; details: Array<{ name: string; calcType: string; rate: number | null; amount: number | null; baseLabel: string; baseAmount: number; fee: number }> } {
    let total = 0;
    const details: Array<{ name: string; calcType: string; rate: number | null; amount: number | null; baseLabel: string; baseAmount: number; fee: number }> = [];
    for (const t of templates) {
      const calcType = t.calcType ?? '';
      const rate = Number(t.rate) ?? 0;
      const amount = Number(t.amount) ?? 0;
      let fee = 0;
      let baseLabel = '';
      let baseAmount = 0;
      if (calcType === 'percent_trade' || calcType === 'percent') {
        fee = tradeAmount * rate;
        baseLabel = '成交金额';
        baseAmount = tradeAmount;
      } else if (calcType === 'percent_paid') {
        fee = paidAmount * rate;
        baseLabel = '实付金额';
        baseAmount = paidAmount;
      } else if (calcType === 'per_order') {
        fee = amount * orderCount;
        baseLabel = '订单数';
        baseAmount = orderCount;
      } else if (calcType === 'per_item') {
        fee = amount * itemCount;
        baseLabel = '件数';
        baseAmount = itemCount;
      } else {
        // fixed / manual / step：直接取固定金额（manual 由用户已填最终值）
        fee = amount;
        baseLabel = '一次性';
        baseAmount = 0;
      }
      total += fee;
      details.push({
        name: t.name ?? '未命名费用',
        calcType,
        rate: calcType.includes('percent') ? rate : null,
        amount: calcType.includes('percent') ? null : amount,
        baseLabel,
        baseAmount: this.r2(baseAmount),
        fee: this.r2(fee),
      });
    }
    return { total, details };
  }

  private r2(n: number): number {
    return Math.round(n * 100) / 100;
  }
  private r4(n: number): number {
    return Math.round(n * 10000) / 10000;
  }

  async listSimulations() {
    const list = await this.simulations.find({ order: { id: 'DESC' }, take: 50 });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return list.map((s) => ({ ...s, platformName: nameMap.get(s.platformId) ?? '' }));
  }

  async detailSimulation(id: number) {
    const sim = await this.simulations.findOne({ where: { id } });
    if (!sim) throw new NotFoundException('测算记录不存在');
    const items = await this.items.find({ where: { simulationId: id } });
    return { ...sim, items };
  }
}

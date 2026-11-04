import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Platform } from '../../database/entities/platform.entity';
import { ProfitConfig } from '../../database/entities/profit-config.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductCostHistory } from '../../database/entities/product-cost-history.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { SkuPriceVersion } from '../../database/entities/sku-price-version.entity';
import { StandardFlow } from '../../database/entities/standard-flow.entity';
import { SalesReconciliation } from '../../database/entities/sales-reconciliation.entity';
import { SkuAdCost } from '../../database/entities/sku-ad-cost.entity';
import { NoAdConfirmation } from '../../database/entities/no-ad-confirmation.entity';
import { MonthStatus } from '../../database/entities/month-status.entity';
import { StandardCategory } from '../../database/entities/standard-category.entity';
import { AdSpendConfirmation } from '../../database/entities/ad-spend-confirmation.entity';
import { CategoryMappingRule } from '../../database/entities/category-mapping-rule.entity';
import { ReconciliationDiffConfirmation } from '../../database/entities/reconciliation-diff-confirmation.entity';
import { SkuAdCostCorrection } from '../../database/entities/sku-ad-cost-correction.entity';
import { ReconciliationVerification } from '../../database/entities/reconciliation-verification.entity';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { alertLevel, calcProfit } from './profit.util';
import { ManualEditPlatformDataDto } from './dto/manual-edit.dto';
import { SalaryService } from '../salary/salary.service';

const COMPONENT_LABELS: Record<string, string> = {
  sales: '销售数据',
  ad: '投流数据',
  logistics: '物流数据',
  other: '其他费用',
};

@Injectable()
export class SummaryService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(ProfitConfig) private readonly profitConfigs: Repository<ProfitConfig>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductCostHistory) private readonly costHistory: Repository<ProductCostHistory>,
    @InjectRepository(ProductSku) private readonly productSkus: Repository<ProductSku>,
    @InjectRepository(SkuAlias) private readonly skuAliases: Repository<SkuAlias>,
    @InjectRepository(StandardFlow) private readonly standardFlows: Repository<StandardFlow>,
    @InjectRepository(SkuPriceVersion) private readonly priceVersions: Repository<SkuPriceVersion>,
    @InjectRepository(SalesReconciliation) private readonly reconciliations: Repository<SalesReconciliation>,
    @InjectRepository(SkuAdCost) private readonly skuAdCosts: Repository<SkuAdCost>,
    @InjectRepository(NoAdConfirmation) private readonly noAdConfirmations: Repository<NoAdConfirmation>,
    @InjectRepository(MonthStatus) private readonly monthStatuses: Repository<MonthStatus>,
    @InjectRepository(StandardCategory) private readonly standardCategories: Repository<StandardCategory>,
    @InjectRepository(AdSpendConfirmation) private readonly adSpendConfirmations: Repository<AdSpendConfirmation>,
    @InjectRepository(CategoryMappingRule) private readonly categoryMappingRules: Repository<CategoryMappingRule>,
    @InjectRepository(ReconciliationDiffConfirmation) private readonly diffConfirmations: Repository<ReconciliationDiffConfirmation>,
    @InjectRepository(SkuAdCostCorrection) private readonly skuAdCostCorrections: Repository<SkuAdCostCorrection>,
    @InjectRepository(ReconciliationVerification) private readonly verifications: Repository<ReconciliationVerification>,
    private readonly salaryService: SalaryService,
  ) {}

  /** 总看板汇总 */
  async overview(month: string, user: AuthenticatedUser) {
    const metrics = await this.computePlatformMetrics(month, user.platformIds);
    const configs = await this.loadConfigs();
    const dataStatus = await this.loadDataStatus(month, user.platformIds);

    let totalRevenue = 0;
    let totalExpense = 0;
    let totalNetRevenue = 0;
    let totalGrossProfit = 0;
    let totalNetProfit = 0;
    let totalSalesGross = 0;
    let totalContribution = 0;

    const platforms = metrics.map((m) => {
      // 未完成销售对账确认的平台不进入正式经营数据合计
      if (m.reconciled) {
        totalRevenue += m.revenue;
        totalExpense += m.totalExpense;
        totalNetRevenue += m.netRevenue;
        totalGrossProfit += m.grossProfit;
        totalNetProfit += m.netProfit;
        totalSalesGross += m.salesGross;
        totalContribution += m.contribution;
      }
      const cfg = configs.get(`${m.platformId}_month`);
      const status = dataStatus.get(m.platformId);
      const missing = this.missingComponents(status, m);
      // 无有效收入 → 未计算；数据不完整 → 数据不完整；否则才按警戒线判定
      const level =
        m.netRevenue === 0
          ? 'uncalculated'
          : missing.length > 0
          ? 'incomplete'
          : alertLevel(
              { salesGrossMargin: m.salesGrossMargin, contributionMargin: m.contributionMargin, netMargin: m.netMargin },
              cfg,
            );
      return {
        ...m,
        alertLevel: level,
        dataComplete: missing.length === 0,
        missing,
      };
    });

    const grossMargin = totalNetRevenue > 0 ? totalGrossProfit / totalNetRevenue : null;
    const netMargin = totalNetRevenue > 0 ? totalNetProfit / totalNetRevenue : null;
    const salesGrossMargin = totalNetRevenue > 0 ? totalSalesGross / totalNetRevenue : null;
    const contributionMargin = totalNetRevenue > 0 ? totalContribution / totalNetRevenue : null;
    // 只有存在有效收入的平台才计入盈利/亏损
    const profitPlatformCount = platforms.filter((p) => p.reconciled && p.revenue > 0 && p.netProfit >= 0).length;
    const lossPlatformCount = platforms.filter((p) => p.reconciled && p.revenue > 0 && p.netProfit < 0).length;
    const uncalculatedCount = platforms.filter((p) => p.reconciled).length - profitPlatformCount - lossPlatformCount;
    const pendingReconcileCount = platforms.filter((p) => !p.reconciled).length;
    const alerts = platforms.filter((p) => p.alertLevel === 'warning' || p.alertLevel === 'severe');
    const incompletePlatforms = platforms.filter((p) => !p.dataComplete);

    return {
      month,
      totalRevenue,
      totalExpense,
      totalNetRevenue,
      totalSalesGross,
      totalContribution,
      totalGrossProfit,
      totalNetProfit,
      salesGrossMargin,
      contributionMargin,
      grossMargin,
      netMargin,
      profitPlatformCount,
      lossPlatformCount,
      uncalculatedCount,
      pendingReconcileCount,
      platformCount: platforms.length,
      platforms,
      alerts,
      incompletePlatforms,
      notice:
        pendingReconcileCount > 0
          ? `有 ${pendingReconcileCount} 个平台尚未完成销售对账确认，未计入当前经营数据。`
          : incompletePlatforms.length > 0
          ? '部分平台数据未上传完整，当前利润数据仅供参考。'
          : null,
    };
  }

  /** 季度/年度正式汇总：按已确认月度数据相加，利润率按汇总金额重算（不平均月度百分比） */
  async periodSummary(type: 'quarter' | 'year', year: number, quarter: number | undefined, user: AuthenticatedUser) {
    const months = this.periodMonths(type, year, quarter ?? 1);
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const sum = {
      revenue: 0, refund: 0, netRevenue: 0, productCost: 0, adCost: 0, logisticsCost: 0,
      otherCost: 0, salaryCost: 0, totalExpense: 0, salesGross: 0, contribution: 0, netProfit: 0,
    };
    const platformSums = new Map<number, { name: string; netRevenue: number; netProfit: number }>();
    const monthRows: any[] = [];
    const missingMonths: string[] = [];
    for (const m of months) {
      const metrics = await this.computePlatformMetrics(m, user.platformIds);
      const recs = metrics.filter((x) => x.reconciled);
      if (!recs.length) { missingMonths.push(m); continue; }
      const row: any = { month: m, revenue: 0, refund: 0, netRevenue: 0, productCost: 0, adCost: 0, logisticsCost: 0, otherCost: 0, salaryCost: 0, totalExpense: 0, netProfit: 0 };
      for (const p of recs) {
        sum.revenue += p.revenue; sum.refund += p.refund; sum.netRevenue += p.netRevenue;
        sum.productCost += p.productCost; sum.adCost += p.adCost; sum.logisticsCost += p.logisticsCost;
        sum.otherCost += p.otherCost; sum.salaryCost += p.salaryCost; sum.totalExpense += p.totalExpense;
        sum.salesGross += p.salesGross; sum.contribution += p.contribution; sum.netProfit += p.netProfit;
        row.revenue += p.revenue; row.refund += p.refund; row.netRevenue += p.netRevenue;
        row.productCost += p.productCost; row.adCost += p.adCost; row.logisticsCost += p.logisticsCost;
        row.otherCost += p.otherCost; row.salaryCost += p.salaryCost; row.totalExpense += p.totalExpense; row.netProfit += p.netProfit;
        const ps = platformSums.get(p.platformId) ?? { name: p.name, netRevenue: 0, netProfit: 0 };
        ps.netRevenue += p.netRevenue; ps.netProfit += p.netProfit;
        platformSums.set(p.platformId, ps);
      }
      monthRows.push(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, r2(v as number)])));
    }
    const t = {
      revenue: r2(sum.revenue), refund: r2(sum.refund), netRevenue: r2(sum.netRevenue),
      productCost: r2(sum.productCost), adCost: r2(sum.adCost), logisticsCost: r2(sum.logisticsCost),
      otherCost: r2(sum.otherCost), salaryCost: r2(sum.salaryCost), totalExpense: r2(sum.totalExpense),
      salesGross: r2(sum.salesGross), contribution: r2(sum.contribution), netProfit: r2(sum.netProfit),
      salesGrossMargin: sum.netRevenue > 0 ? r2(sum.salesGross / sum.netRevenue) : null,
      contributionMargin: sum.netRevenue > 0 ? r2(sum.contribution / sum.netRevenue) : null,
      netMargin: sum.netRevenue > 0 ? r2(sum.netProfit / sum.netRevenue) : null,
    };
    return {
      type, year, quarter: type === 'quarter' ? quarter : undefined,
      months,
      complete: missingMonths.length === 0,
      missingMonths,
      total: t,
      monthRows,
      platforms: Array.from(platformSums.entries()).map(([id, s]) => ({
        platformId: id, name: s.name,
        netRevenue: r2(s.netRevenue), netProfit: r2(s.netProfit),
        netMargin: s.netRevenue > 0 ? r2(s.netProfit / s.netRevenue) : null,
      })),
    };
  }

  /** 季度/年度包含的月份列表 */
  private periodMonths(type: 'quarter' | 'year', year: number, quarter: number): string[] {
    const out: string[] = [];
    if (type === 'quarter') {
      const start = (quarter - 1) * 3 + 1;
      for (let m = start; m < start + 3; m++) out.push(`${year}-${String(m).padStart(2, '0')}`);
    } else {
      for (let m = 1; m <= 12; m++) out.push(`${year}-${String(m).padStart(2, '0')}`);
    }
    return out;
  }

  /** 单平台详情：当月明细 + 近 6 个月趋势 */
  async platformDetail(platformId: number, month: string, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) return null;
    const metrics = await this.computePlatformMetrics(month, user.platformIds);
    const current = metrics.find((m) => m.platformId === platformId);
    if (!current) return null;

    const configs = await this.loadConfigs();
    const cfg = configs.get(`${platformId}_month`);
    const status = (await this.loadDataStatus(month, [platformId])).get(platformId);
    const missing = this.missingComponents(status, current);

    const start = this.addMonths(month, -5);
    const trend = await this.trend([platformId], start, month, user);
    const costInfo = (await this.computeProductCost(month, [platformId])).get(platformId);
    // 工资分摊到本平台的人员明细（人员/工资组成/分摊方式/平台分摊额/来源月份，§三.8 下钻）
    const salaryDetails = await this.query(
      `SELECT sa.amount, sa.ratio, sa.method, e.name AS employeeName, e.employee_no AS employeeNo,
              sd.total AS salaryTotal, sd.base_salary AS baseSalary, sd.commission AS commission,
              sd.bonus AS bonus, sd.insurance AS insurance, sd.other AS other, sd.source AS sourceMonth
       FROM salary_allocations sa
       JOIN salary_data sd ON sd.id = sa.salary_id
       JOIN employees e ON e.id = sd.employee_id
       WHERE sd.month = ? AND sa.platform_id = ?`,
      [month, platformId],
    );

    return {
      current: {
        ...current,
        alertLevel:
          current.netRevenue === 0
            ? 'uncalculated'
            : missing.length > 0
            ? 'incomplete'
            : alertLevel(
                { salesGrossMargin: current.salesGrossMargin, contributionMargin: current.contributionMargin, netMargin: current.netMargin },
                cfg,
              ),
        alertConfig: cfg ?? null,
        dataComplete: missing.length === 0,
        missing,
        productCostDetails: costInfo?.details ?? [],
        salaryDetails,
      },
      trend,
    };
  }

  /** 月度趋势（单平台或多平台），与总看板同源：统一从 standard_flows + erp_orders + 工资读取 */
  async trend(platformIds: number[], start: string, end: string, user: AuthenticatedUser) {
    const pids = platformIds.filter((id) => user.platformIds.includes(id));
    if (!pids.length) return [];
    const inClause = this.in(pids);

    const flowRows = await this.query(
      `SELECT month,
         COALESCE(SUM(CASE WHEN category_l1='revenue' THEN std_amount ELSE 0 END),0) AS revenue,
         COALESCE(SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END),0) AS refund,
         COALESCE(SUM(CASE WHEN category_l1='ad' AND (batch_id IS NOT NULL OR raw_type <> '手动调整-投流') THEN -std_amount ELSE 0 END),0) AS adCost,
         COALESCE(SUM(CASE WHEN category_l1='logistics' THEN -std_amount ELSE 0 END),0) AS flowLogistics,
         COALESCE(SUM(CASE WHEN category_l1='other' THEN -std_amount ELSE 0 END),0) AS otherCost
       FROM standard_flows
       WHERE month BETWEEN ? AND ? AND platform_id IN (${inClause}) AND in_pnl = 1
       GROUP BY month`,
      [start, end, ...pids],
    );
    const transferRows = await this.query(
      `SELECT month,
              COALESCE(SUM(CASE WHEN direction = 'income' THEN std_amount ELSE 0 END),0) AS rechargeInflow,
              COALESCE(SUM(CASE WHEN direction = 'expense' THEN -std_amount ELSE 0 END),0) AS withdrawal
       FROM standard_flows WHERE month BETWEEN ? AND ? AND platform_id IN (${inClause}) AND is_transfer = 1
         AND (source_file_role IS NULL OR source_file_role <> '汇总核验')
       GROUP BY month`,
      [start, end, ...pids],
    );
    const erpRows = await this.query(
      `SELECT e.ship_month AS month, SUM(e.express_fee + e.operation_fee) AS erpLogistics, SUM(e.base_quantity) AS quantity, COUNT(*) AS orderCount
       FROM erp_orders e
       WHERE e.ship_month BETWEEN ? AND ? AND e.platform_id IN (${inClause}) AND e.pending = 0
       GROUP BY e.ship_month`,
      [start, end, ...pids],
    );
    const interceptRows = await this.query(
      `SELECT b.month, SUM(a.amount) AS interceptFee
       FROM logistics_intercept_allocations a
       JOIN logistics_bills b ON b.id = a.bill_id
       WHERE b.month BETWEEN ? AND ? AND a.platform_id IN (${inClause})
       GROUP BY b.month`,
      [start, end, ...pids],
    );
    const costRows = await this.query(
      `SELECT e.ship_month AS month, e.base_sku, e.product_name, SUM(e.base_quantity) AS quantity
       FROM erp_orders e WHERE e.ship_month BETWEEN ? AND ? AND e.platform_id IN (${inClause})
       GROUP BY e.ship_month, e.base_sku, e.product_name`,
      [start, end, ...pids],
    );
    const salaryRows = await this.query(
      `SELECT sd.month, SUM(sa.amount) salaryCost
       FROM salary_allocations sa JOIN salary_data sd ON sd.id = sa.salary_id
       WHERE sd.month BETWEEN ? AND ? AND sa.platform_id IN (${inClause})
       GROUP BY sd.month`,
      [start, end, ...pids],
    );
    // 单品投流（sku_ad_costs）按月合计，与 standard_flows 的「投流」同构成平台投流（与 computePlatformMetrics 同口径）
    const skuAdRows = await this.query(
      `SELECT month, COALESCE(SUM(amount),0) AS skuAd
       FROM sku_ad_costs
       WHERE month BETWEEN ? AND ? AND platform_id IN (${inClause})
         AND status != 'conflict' AND status != 'voided' AND COALESCE(voided, 0) = 0
       GROUP BY month`,
      [start, end, ...pids],
    );
    const skuAdMap = new Map(skuAdRows.map((r) => [r.month, Number(r.skuAd ?? 0)]));

    const products = await this.products.find();
    const byName = new Map<string, Product>(products.map((p) => [p.name, p]));
    const costByMonth = new Map<string, number>();
    for (const r of costRows) {
      const unit = byName.get(String(r.product_name ?? '')) || byName.get(String(r.base_sku ?? ''));
      const unitCost = unit ? Number(unit.cost ?? 0) : 0;
      costByMonth.set(r.month, (costByMonth.get(r.month) ?? 0) + Number(r.quantity ?? 0) * unitCost);
    }

    const flowMap = new Map(flowRows.map((r) => [r.month, r]));
    const transferMap = new Map(transferRows.map((r) => [r.month, r]));
    const erpMap = new Map(erpRows.map((r) => [r.month, r]));
    const interceptMap = new Map(interceptRows.map((r) => [r.month, r]));
    const salaryMap = new Map(salaryRows.map((r) => [r.month, r]));

    return this.monthRange(start, end).map((month) => {
      const f = flowMap.get(month) ?? {};
      const tr = transferMap.get(month) ?? {};
      const erp = erpMap.get(month) ?? {};
      const it = interceptMap.get(month) ?? {};
      const sa = salaryMap.get(month) ?? {};
      const revenue = Number(f.revenue ?? 0);
      const refund = Number(f.refund ?? 0);
      const netRevenue = revenue - refund;
      const productCost = Number(costByMonth.get(month) ?? 0);
      const adCost = Number(f.adCost ?? 0) + (skuAdMap.get(month) ?? 0);
      const logisticsCost = Number(f.flowLogistics ?? 0) + Number(erp.erpLogistics ?? 0) + Number(it.interceptFee ?? 0);
      const otherCost = Number(f.otherCost ?? 0);
      const salaryCost = Number(sa.salaryCost ?? 0);
      const totalExpense = productCost + adCost + logisticsCost + otherCost + salaryCost;
      const withdrawal = Number(tr.withdrawal ?? 0);
      const p = calcProfit(netRevenue, productCost, adCost, logisticsCost, otherCost, salaryCost);
      return {
        month,
        revenue,
        refund,
        netRevenue,
        orders: Number(erp.orderCount ?? 0),
        quantity: Number(erp.quantity ?? 0),
        adCost,
        logisticsCost,
        otherCost,
        withdrawal,
        rechargeInflow: Number(tr.rechargeInflow ?? 0),
        totalExpense,
        salaryCost,
        ...p,
      };
    });
  }

  /** 生成 start~end 之间的连续月份列表（含无数据月份） */
  private monthRange(start: string, end: string): string[] {
    const out: string[] = [];
    let m = start;
    while (m <= end) {
      out.push(m);
      m = this.addMonths(m, 1);
    }
    return out;
  }

  /** 预警状态（供 alert 模块使用） */
  async alertStatus(month: string, user: AuthenticatedUser) {
    const metrics = await this.computePlatformMetrics(month, user.platformIds);
    const configs = await this.loadConfigs();
    const dataStatus = await this.loadDataStatus(month, user.platformIds);
    return metrics.map((m) => {
      const cfg = configs.get(`${m.platformId}_month`);
      const missing = this.missingComponents(dataStatus.get(m.platformId), m);
      const level =
        m.netRevenue === 0
          ? 'uncalculated'
          : missing.length > 0
          ? 'incomplete'
          : alertLevel(
              { salesGrossMargin: m.salesGrossMargin, contributionMargin: m.contributionMargin, netMargin: m.netMargin },
              cfg,
            );
      return {
        platformId: m.platformId,
        code: m.code,
        name: m.name,
        salesGrossMargin: m.salesGrossMargin,
        contributionMargin: m.contributionMargin,
        netMargin: m.netMargin,
        level,
      };
    });
  }

  /** 解析单品投流「有效版本」：文件原始记录只读，修正单覆盖产品归属/平台/月份/金额。
   *  返回修正后的有效行（含 corrected 标记），过滤掉已作废记录；原始记录本身不变。 */
  private async resolveSkuAdCosts(targetMonth?: string): Promise<any[]> {
    const rows = await this.skuAdCosts.find();
    const corrections = await this.skuAdCostCorrections.find({ order: { id: 'DESC' } });
    const corrByAd = new Map<number, SkuAdCostCorrection>();
    for (const c of corrections) {
      if (!corrByAd.has(c.skuAdCostId)) corrByAd.set(c.skuAdCostId, c);
    }
    let resolved = rows.map((r) => {
      const c = corrByAd.get(r.id);
      if (c) {
        return {
          ...r,
          month: c.month,
          platformId: c.platformId,
          productId: c.productId,
          skuId: c.skuId,
          account: c.account,
          amount: c.amount,
          corrected: true,
        };
      }
      return { ...r, corrected: false };
    });
    // 过滤作废记录（status=voided 或 voided=1）
    resolved = resolved.filter((r) => r.status !== 'voided' && (r as any).voided !== 1);
    if (targetMonth) resolved = resolved.filter((r) => r.month === targetMonth);
    return resolved;
  }

  /** 产品维度月度经营表现：销售毛利 / 贡献毛利分层，投流区分「直接归属」与「估算分摊」 */
  async productProfit(month: string, user: AuthenticatedUser) {
    let pids = user.platformIds;
    if (!pids.length) return [];
    // 只统计已完成销售对账确认的平台
    const recs = await this.reconciliations.find({ where: { month, status: 'confirmed' } });
    const confirmedPids = new Set(recs.map((r) => r.platformId));
    pids = pids.filter((id) => confirmedPids.has(id));
    if (!pids.length) return [];
    const inClause = this.in(pids);

    // 聚水潭订单商品行（排除异常行）；卖家实收/退款是订单级字段，先按订单去重，再按行买家实付占比分摊到 SKU
    const rawLines = await this.query(
      `SELECT j.platform_id, j.sku, j.product_name, j.online_order_no,
              j.quantity, j.seller_received, j.buyer_paid, j.product_amount,
              j.order_refund_amount, j.refund_quantity, j.refund_status
       FROM jst_order_lines j
       WHERE j.order_time LIKE ? AND j.platform_id IN (${inClause}) AND j.anomaly = 0`,
      [`${month}-%`, ...pids],
    );

    // 订单级信息：卖家实收取 MAX；正式退款 = 成功退款按买家实付、部分退款成功按实际退款金额（等待/未申请/关闭不进正式）
    const orderInfo = new Map<string, { seller: number; buyer: number; product: number; refund: number }>();
    for (const r of rawLines) {
      const ono = String(r.online_order_no ?? '');
      if (!ono) continue;
      const o = orderInfo.get(ono) ?? { seller: 0, buyer: 0, product: 0, refund: 0 };
      o.seller = Math.max(o.seller, Number(r.seller_received ?? 0));
      o.buyer += Number(r.buyer_paid ?? 0);
      o.product += Number(r.product_amount ?? 0);
      const rs = String(r.refund_status ?? '');
      o.refund += rs === '成功退款' ? Number(r.buyer_paid ?? 0)
        : rs === '部分退款成功' ? Number(r.order_refund_amount ?? 0) : 0;
      orderInfo.set(ono, o);
    }

    const { bySku, byAlias, byProductName } = await this.buildSkuResolver();
    const priceMap = await this.buildPriceResolver();
    const products = await this.products.find();
    const productNameMap = new Map(products.map((p) => [p.id, p.name]));
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));

    const resolveSku = (pid: number, rawSku: string) =>
      byAlias.get(`${pid}_${rawSku}`) ?? bySku.get(String(rawSku ?? '').toLowerCase());
    // 产品级映射：商品名 → 产品（SKU 待补充）
    const resolveProductByName = (pid: number, productName: string) =>
      byProductName.get(`${pid}_${productName}`) ?? null;

    // 按 (平台 + 标准规格ID) 聚合；未匹配款号按原始款号单独成行
    const agg = new Map<string, any>();
    for (const r of rawLines) {
      const pid = Number(r.platform_id);
      const rawSku = String(r.sku ?? '');
      let sku = resolveSku(pid, rawSku);
      // 无 SKU/款号未映射时，尝试按商品名归入标准产品（产品级映射，SKU 待补充）
      const nameProductId = sku ? null : resolveProductByName(pid, String(r.product_name ?? ''));
      const ono = String(r.online_order_no ?? '');
      const order = orderInfo.get(ono);
      const lineBuyer = Number(r.buyer_paid ?? 0);
      const lineProduct = Number(r.product_amount ?? 0);
      // 订单收入 = 卖家实收（>0）否则买家实付；分配基础 = 买家实付（>0）否则商品金额
      const orderIncome = order ? order.seller : 0;
      const orderBasis = order ? (order.buyer > 0 ? order.buyer : order.product) : 0;
      const lineBasis = order && order.buyer > 0 ? lineBuyer : lineProduct;
      let lineIncome = 0;
      if (order && orderIncome > 0 && orderBasis > 0) lineIncome = (orderIncome * lineBasis) / orderBasis;
      // 行退款：订单退款按行买家实付占比分摊（无订单号则不分摊退款）
      let lineRefund = 0;
      if (order && order.refund > 0 && orderBasis > 0) lineRefund = (order.refund * lineBasis) / orderBasis;

      const key = sku ? `${pid}_${sku.id}` : nameProductId ? `${pid}_product_${nameProductId}` : `${pid}_raw_${rawSku}`;
      const item = agg.get(key) ?? {
        platformId: pid,
        sku,
        rawSku: sku ? null : rawSku,
        nameMappedProductId: nameProductId ?? null,
        quantity: 0,
        income: 0,
        refundAmount: 0,
        refundQuantity: 0,
        productName: '',
        orderNos: new Set<string>(),
      };
      item.quantity += Number(r.quantity ?? 0);
      item.income += lineIncome;
      item.refundAmount += lineRefund;
      item.refundQuantity += Number(r.refund_quantity ?? 0);
      if (ono) item.orderNos.add(ono);
      if (!item.productName) item.productName = String(r.product_name ?? '');
      agg.set(key, item);
    }
    // 订单数 = 去重订单号数量
    for (const item of agg.values()) {
      item.orderCount = item.orderNos.size;
      delete item.orderNos;
    }

    const list = Array.from(agg.values());
    // 产品销量贡献使用「订单月经营」口径：直接采用聚水潭订单明细（卖家实收/退款），
    // 不做平台账单缩放，也不要求与平台账单月口径相等。
    const totalQuantity = list.reduce((a, r) => a + r.quantity, 0);
    const totalBaseQuantity = list.reduce((a, r) => a + r.quantity * (r.sku ? r.sku.conversionFactor : 1), 0);
    const totalNetRevenue = list.reduce((a, r) => a + (r.income - r.refundAmount), 0);

    // 平台级费用（账单月）：投流/物流(账单+云仓+拦截)/其他，按各产品净销售额占比分摊到单品
    const feeRows = await this.query(
      `SELECT platform_id,
         COALESCE(SUM(CASE WHEN category_l1='ad' THEN -std_amount ELSE 0 END),0) AS ad,
         COALESCE(SUM(CASE WHEN category_l1='logistics' THEN -std_amount ELSE 0 END),0) AS flowLogistics,
         COALESCE(SUM(CASE WHEN category_l1='other' THEN -std_amount ELSE 0 END),0) AS other
       FROM standard_flows WHERE month = ? AND platform_id IN (${inClause}) AND in_pnl = 1
       GROUP BY platform_id`,
      [month, ...pids],
    );
    const erpFeeRows = await this.query(
      `SELECT e.platform_id, SUM(e.express_fee + e.operation_fee) AS erpLogistics
       FROM erp_orders e WHERE e.ship_month = ? AND e.platform_id IN (${inClause}) AND e.pending = 0
       GROUP BY e.platform_id`,
      [month, ...pids],
    );
    const interceptRows = await this.query(
      `SELECT a.platform_id, SUM(a.amount) AS interceptFee
       FROM logistics_intercept_allocations a JOIN logistics_bills b ON b.id = a.bill_id
       WHERE b.month = ? AND a.platform_id IN (${inClause})
       GROUP BY a.platform_id`,
      [month, ...pids],
    );
    const platformNetRevenue = new Map<number, number>();
    for (const r of list) {
      platformNetRevenue.set(r.platformId, (platformNetRevenue.get(r.platformId) ?? 0) + (r.income - r.refundAmount));
    }
    const feeMap = new Map<number, { ad: number; logistics: number; other: number }>();
    for (const pid of pids) {
      const f = feeRows.find((x) => Number(x.platform_id) === pid) ?? {};
      const e = erpFeeRows.find((x) => Number(x.platform_id) === pid) ?? {};
      const it = interceptRows.find((x) => Number(x.platform_id) === pid) ?? {};
      feeMap.set(pid, {
        ad: Number(f.ad ?? 0),
        logistics: Number(f.flowLogistics ?? 0) + Number(e.erpLogistics ?? 0) + Number(it.interceptFee ?? 0),
        other: Number(f.other ?? 0),
      });
    }

    // 单品投流费用：只映射到「产品大类」，不强制拆到 SKU。
    // 有 productId 或 skuId（可回溯到产品）的记录 → 产品投流；仅有平台、无产品（含待确认）→ 未分配投流。
    // status='conflict'（与无投流确认冲突、已隔离）不参与任何分摊，单独在单品投流页处理。
    const skuAdRows = (await this.resolveSkuAdCosts(month)).filter((a) => a.status !== 'conflict');
    const productAdMap = new Map<string, number>(); // key: `${platformId}_${productId}`
    const platformAdMap = new Map<number, number>(); // 未分配投流（无产品/SKU）
    const skuIdToProductId = new Map<number, number>();
    for (const s of bySku.values()) skuIdToProductId.set(s.id, s.productId);
    for (const a of skuAdRows) {
      const amt = Number(a.amount ?? 0);
      const pid = a.platformId ?? null;
      const productId = a.productId ?? (a.skuId != null ? skuIdToProductId.get(a.skuId) ?? null : null);
      if (productId != null && pid != null) {
        const key = `${pid}_${productId}`;
        productAdMap.set(key, (productAdMap.get(key) ?? 0) + amt);
      } else if (pid != null) {
        platformAdMap.set(pid, (platformAdMap.get(pid) ?? 0) + amt);
      }
    }
    // 平台级「确认无投流」 + 产品级「确认无投流」（ad_spend_confirmations）
    const noAdRows = await this.noAdConfirmations.find({ where: { month } });
    const noAdPids = new Set(noAdRows.map((r) => r.platformId));
    const productNoAdRows = await this.adSpendConfirmations.find({ where: { month, status: 'confirmed' } });
    const productNoAdMap = new Set<string>(); // `${platformId}_${productId}`
    for (const c of productNoAdRows) {
      if (c.productId != null) productNoAdMap.add(`${c.platformId}_${c.productId}`);
    }

    return list.map((r) => {
      const pid = r.platformId;
      const income = r.income;
      const refundAmount = r.refundAmount;
      const netRevenue = income - refundAmount;
      const quantity = r.quantity;
      const orderCount = r.orderCount;
      const refundQuantity = r.refundQuantity;
      const sku = r.sku;
      // 产品级映射（SKU 待补充）时，商品归入产品但无 SKU
      const productId = sku?.productId ?? r.nameMappedProductId ?? null;

      const version = sku ? this.resolvePrice(priceMap.get(sku.id), `${month}-01`, pid) : null;
      const unitProductCost = sku ? (version ? Number(version.cost ?? 0) : Number(sku.cost ?? 0)) : 0;
      const unitProcessingFee = sku ? (version ? Number(version.processingFee ?? 0) : Number(sku.processingFee ?? 0)) : 0;
      const unitPackingCost = sku ? (version ? Number(version.packingCost ?? 0) : Number(sku.packingCost ?? 0)) : 0;
      const unitCost = unitProductCost + unitProcessingFee + unitPackingCost;
      const conversionFactor = sku ? sku.conversionFactor : 1;
      const baseQuantity = quantity * conversionFactor; // 基础单位销量 = 规格销量 × 换算系数
      const productCost = Math.round(unitProductCost * quantity * 100) / 100;
      const processingFee = Math.round(unitProcessingFee * quantity * 100) / 100;
      const packingCost = Math.round(unitPackingCost * quantity * 100) / 100;
      const cost = productCost + processingFee + packingCost;

      // 平台级费用按净销售额占比分摊到单品
      const fee = feeMap.get(pid) ?? { ad: 0, logistics: 0, other: 0 };
      const feeRatio = (platformNetRevenue.get(pid) ?? 0) > 0 ? netRevenue / platformNetRevenue.get(pid)! : 0;
      const logisticsCost = Math.round(fee.logistics * feeRatio * 100) / 100;
      const otherCost = Math.round(fee.other * feeRatio * 100) / 100;

      // 投流：只取「已确认映射到产品大类」的真实投流，不按 SKU 销售额拆分、不把未分配投流摊给产品
      const rawProductAd = productId != null
        ? Math.round((productAdMap.get(`${pid}_${productId}`) ?? 0) * 100) / 100
        : 0;
      const unassignedAd = Math.round((platformAdMap.get(pid) ?? 0) * 100) / 100;

      // 投流状态权威规则（§六.1）：有效投流最高优先级 HAS_AD > NO_AD_PRODUCT/NO_AD_PLATFORM > UNCONFIRMED。
      // 只要存在有效投流金额就显示「有投流」；无投流确认只在无投流时才生效，不覆盖有效投流。
      const hasProductNoAd = productNoAdMap.has(`${pid}_${productId}`);
      const hasPlatformNoAd = noAdPids.has(pid);
      const noAd = hasProductNoAd || hasPlatformNoAd;
      const hasSales = netRevenue > 0 || quantity > 0;
      let adStatus: string;
      let productAd = rawProductAd;
      let conflictAd = 0;
      let noAdConflict = false;
      if (rawProductAd > 0) {
        adStatus = 'direct';
        noAdConflict = noAd; // 存在无投流确认但仍有有效投流 → 供前端提示冲突
      } else if (noAd) {
        adStatus = 'none';
      } else if (unassignedAd > 0) {
        adStatus = 'unassigned';
      } else if (hasSales) {
        adStatus = 'pending';
      } else {
        adStatus = 'not_applicable';
      }
      const adCost = productAd; // 同一产品的各规格共享产品级投流，前端聚合时按产品去重

      const salesGross = netRevenue - cost;
      const salesGrossMargin = netRevenue > 0 ? salesGross / netRevenue : 0;
      const contribution = salesGross - logisticsCost - otherCost - adCost;
      const contributionMargin = netRevenue > 0 ? contribution / netRevenue : 0;
      const roas = adCost > 0 ? (netRevenue / adCost) : null;

      return {
        baseSku: sku ? sku.sku : r.rawSku,
        productId,
        skuId: sku?.id ?? null,
        name: (productId != null ? productNameMap.get(productId) : null) ?? r.productName ?? r.rawSku ?? '未映射',
        spec: sku?.name ?? (productId != null ? '待补充规格' : null),
        platformId: pid,
        platformName: nameMap.get(pid) ?? '',
        revenue: income,
        refund: refundAmount,
        refundQuantity,
        netRevenue,
        quantity,
        conversionFactor,
        baseQuantity,
        orderCount,
        unitCost,
        cost,
        productCost,
        processingFee,
        packingCost,
        adCost,
        productAd,
        conflictAd,
        noAdConflict,
        unassignedAd,
        adAllocationMethod: productAd > 0 ? 'direct' : unassignedAd > 0 ? 'unassigned' : 'none',
        logisticsCost,
        otherCost,
        salesGross,
        salesGrossMargin,
        contribution,
        contributionMargin,
        grossProfit: contribution,
        grossMargin: contributionMargin,
        roas,
        adStatus,
        quantityRatio: totalQuantity > 0 ? quantity / totalQuantity : null,
        baseQuantityRatio: totalBaseQuantity > 0 ? baseQuantity / totalBaseQuantity : null,
        revenueRatio: totalNetRevenue > 0 ? netRevenue / totalNetRevenue : null,
        incomeSource: '聚水潭订单（订单月）',
        feeAllocationMethod: '按该平台净销售额占比分摊（账单月费用）',
      };
    });
  }

  /** 产品财务净销售额（第 34 轮 §2.3/§3/§8）：把平台已确认净销售额按逐单桥接分配到标准产品，
   *  无法精确归产品的平台补贴/未匹配金额按已匹配产品占比分摊；Σ 产品 = 平台正式净销售额（闭合，尾差 ≤0.01）。 */
  async productFinancial(month: string, user: AuthenticatedUser) {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const pids = user.platformIds;
    const recs = await this.reconciliations.find({ where: { month, status: 'confirmed' } });
    const confirmedPids = new Set(recs.map((r) => r.platformId));
    const platforms = await this.platforms.find();
    const pnameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const prodNameMap = new Map(products.map((p) => [p.id, p.name]));

    // 平台账单：按订单号汇总「收入(商品销售收入+平台补贴) − 退款(商品退款)」的净额（资金月）
    const billOrders = await this.query(
      `SELECT platform_id, order_no,
              SUM(CASE WHEN category_l1='revenue' AND category_l2 IN ('商品销售收入','平台补贴/优惠券收入') THEN std_amount ELSE 0 END) AS goods,
              SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END) AS refund
       FROM standard_flows WHERE month = ? AND platform_id IN (${this.in(pids)}) AND in_pnl = 1 AND order_no IS NOT NULL
       GROUP BY platform_id, order_no`,
      [month, ...pids],
    );
    // 平台级（无订单号）收入/退款净额：平台补贴、跨期调整等，按已匹配产品占比分摊
    const platformFlows = await this.query(
      `SELECT platform_id,
              SUM(CASE WHEN category_l1='revenue' AND category_l2 IN ('商品销售收入','平台补贴/优惠券收入') THEN std_amount ELSE 0 END) AS goods,
              SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END) AS refund
       FROM standard_flows WHERE month = ? AND platform_id IN (${this.in(pids)}) AND in_pnl = 1 AND (order_no IS NULL OR order_no = '')
       GROUP BY platform_id`,
      [month, ...pids],
    );

    // 聚水潭订单行（下单月，排除异常）→ 订单 → 产品（按卖家实收占比拆多产品订单）
    const jstLines = await this.query(
      `SELECT platform_id, online_order_no, sku, product_name, seller_received
       FROM jst_order_lines WHERE order_time LIKE ? AND platform_id IN (${this.in(pids)}) AND anomaly = 0`,
      [`${month}-%`, ...pids],
    );
    const { bySku, byAlias, byProductName } = await this.buildSkuResolver();
    const resolveProduct = (pid: number, rawSku: string, productName: string) => {
      if (rawSku) {
        const a = byAlias.get(`${pid}_${rawSku}`);
        if (a) return a.productId;
        const s = bySku.get(String(rawSku ?? '').toLowerCase());
        if (s) return s.productId;
      }
      if (productName) return byProductName.get(`${pid}_${productName}`) ?? null;
      return null;
    };

    const result: any[] = [];
    for (const pid of pids) {
      if (!confirmedPids.has(pid)) continue;
      const rec = recs.find((r) => r.platformId === pid)!;
      const confirmedNet = r2(Number(rec.confirmedRevenue ?? 0) - Number(rec.confirmedRefund ?? 0));

      const billByOrder = new Map<string, number>(); // order_no → 净额（收入−退款）
      for (const b of billOrders) {
        if (Number(b.platform_id) !== pid) continue;
        const net = Number(b.goods ?? 0) - Number(b.refund ?? 0);
        for (const c of this.normalizeExternalOrderNo(b.order_no)) {
          billByOrder.set(c, (billByOrder.get(c) ?? 0) + net);
        }
      }
      const pf = platformFlows.find((x) => Number(x.platform_id) === pid) ?? { goods: 0, refund: 0 };
      const platformNet = Number(pf.goods ?? 0) - Number(pf.refund ?? 0);

      const orderProducts = new Map<string, Map<number, number>>();
      for (const j of jstLines) {
        if (Number(j.platform_id) !== pid) continue;
        const canonical = this.normalizeExternalOrderNo(j.online_order_no);
        if (!canonical.length) continue;
        const productId = resolveProduct(pid, String(j.sku ?? ''), String(j.product_name ?? ''));
        const share = Number(j.seller_received ?? 0);
        for (const c of canonical) {
          if (!orderProducts.has(c)) orderProducts.set(c, new Map());
          const m = orderProducts.get(c)!;
          const key = productId ?? -1;
          m.set(key, (m.get(key) ?? 0) + share);
        }
      }

      const productFin = new Map<number, number>();
      let unmatched = platformNet;
      for (const [orderNo, net] of billByOrder) {
        const prodMap = orderProducts.get(orderNo);
        if (!prodMap || !prodMap.size) { unmatched += net; continue; }
        const totalShare = Array.from(prodMap.values()).reduce((s, x) => s + x, 0);
        for (const [k, share] of prodMap) {
          const alloc = totalShare > 0 ? net * share / totalShare : 0;
          if (k === -1) { unmatched += alloc; continue; }
          productFin.set(k, (productFin.get(k) ?? 0) + alloc);
        }
      }
      // 未匹配金额按已匹配产品占比分摊（§2.3.2）
      const matchedTotal = Array.from(productFin.values()).reduce((s, x) => s + x, 0);
      if (unmatched !== 0 && matchedTotal > 0) {
        for (const [k, v] of productFin) productFin.set(k, v + unmatched * v / matchedTotal);
      }
      // 闭合：Σ 产品 = 平台正式净销售额（尾差补到最大产品，保证精确闭合）
      const products2 = Array.from(productFin.entries()).map(([productId, amount]) => ({
        productId, productName: prodNameMap.get(productId) ?? '未映射', financialNet: r2(amount),
      }));
      products2.sort((a, b) => b.financialNet - a.financialNet);
      if (products2.length) {
        const othersSum = products2.slice(1).reduce((s, p) => s + p.financialNet, 0);
        products2[0].financialNet = r2(confirmedNet - othersSum);
      }
      const totalFin = products2.reduce((s, p) => s + p.financialNet, 0);
      result.push({
        platformId: pid,
        platformName: pnameMap.get(pid) ?? '',
        confirmedNet,
        productCount: products2.length,
        products: products2,
        closed: Math.abs(totalFin - confirmedNet) <= 0.011,
        tailDiff: r2(totalFin - confirmedNet),
      });
    }
    return { month, platforms: result };
  }

  /**
   * 单品投流状态矩阵（本轮 §3）：按 (月份, 平台, 产品大类) 汇总「完整产品清单 + 统一投流状态」。
   * 产品来源 = 当月销售产品 ∪ 投流映射产品 ∪ 无投流确认产品 ∪ 待映射推广商品。
   * 供「单品投流」页与「产品月度经营测算」共用，保证状态一致。
   */
  async productAdStatus(month: string, user: AuthenticatedUser) {
    const pids = user.platformIds;
    if (!pids.length) return { products: [], pending: [], conflicts: [], totals: { confirmedNoAd: 0, productCount: 0 } };
    const inClause = this.in(pids);
    const platforms = await this.platforms.find();
    const pnameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const prodNameMap = new Map(products.map((p) => [p.id, p.name]));
    const { bySku, byAlias, byProductName } = await this.buildSkuResolver();
    const skuIdToProductId = new Map<number, number>();
    for (const s of bySku.values()) skuIdToProductId.set(s.id, s.productId);

    // 当月销售（聚水潭订单，排除异常行）
    const salesRows = await this.query(
      `SELECT j.platform_id AS pid, j.sku, j.product_name,
              SUM(j.quantity) AS qty, COUNT(DISTINCT j.online_order_no) AS orders,
              COALESCE(SUM(j.buyer_paid),0) AS buyerPaid
       FROM jst_order_lines j
       WHERE j.order_time LIKE ? AND j.platform_id IN (${inClause}) AND j.anomaly = 0
       GROUP BY j.platform_id, j.sku, j.product_name`,
      [`${month}-%`, ...pids],
    );
    // 投流记录（含 confirmed/pending/conflict）
    const adRows = await this.resolveSkuAdCosts(month);
    // 产品级无投流确认
    const noAdRows = await this.adSpendConfirmations.find({ where: { month, status: 'confirmed' } });
    // 平台级无投流确认
    const platformNoAdRows = await this.noAdConfirmations.find({ where: { month } });
    const platformNoAdPids = new Set(platformNoAdRows.map((r) => r.platformId));

    const agg = new Map<string, any>();
    const ensure = (pid: number, productId: number | null, name?: string) => {
      const key = `${pid}_${productId ?? 'unassigned'}`;
      let a = agg.get(key);
      if (!a) {
        a = {
          platformId: pid,
          platformName: pnameMap.get(pid) ?? '',
          productId,
          productName: name ?? (productId != null ? prodNameMap.get(productId) ?? '' : ''),
          quantity: 0,
          orders: 0,
          salesAmount: 0,
          adAmount: 0,
          conflictAmount: 0,
          noAd: false,
          adStatus: 'unconfirmed',
          adRecords: [] as any[],
        };
        agg.set(key, a);
      }
      return a;
    };

    // 1) 销售产品
    for (const r of salesRows) {
      const pid = Number(r.pid);
      // SKU 别名优先，其次款号直配，最后按商品名回退到标准产品（产品级映射）
      const sku = byAlias.get(`${pid}_${r.sku}`) ?? bySku.get(String(r.sku ?? '').toLowerCase());
      const productId = sku?.productId ?? byProductName.get(`${pid}_${String(r.product_name ?? '')}`) ?? null;
      const a = ensure(pid, productId, productId != null ? prodNameMap.get(productId) : String(r.product_name ?? ''));
      a.quantity += Number(r.qty ?? 0);
      a.orders += Number(r.orders ?? 0);
      a.salesAmount += Number(r.buyerPaid ?? 0);
      if (!a.productName) a.productName = String(r.product_name ?? '');
    }

    // 2) 投流记录
    for (const ad of adRows) {
      if (ad.platformId == null) continue;
      const productId = ad.productId ?? (ad.skuId != null ? skuIdToProductId.get(ad.skuId) ?? null : null);
      const key = `${ad.platformId}_${productId ?? 'unassigned'}`;
      let a = agg.get(key);
      if (!a && productId != null) a = ensure(ad.platformId, productId, prodNameMap.get(productId));
      if (!a) {
        // 待映射推广商品（无产品、无销售），也纳入清单
        a = ensure(ad.platformId, null, ad.productName ?? ad.sku ?? '待映射');
      }
      const rec = {
        id: ad.id,
        productName: ad.productName ?? null,
        sku: ad.sku ?? null,
        account: ad.account ?? null,
        amount: Number(ad.amount ?? 0),
        status: ad.status,
        source: ad.source ?? (ad.fileHash ? 'file' : 'manual'),
        corrected: (ad as any).corrected ?? false,
        voided: (ad as any).voided ?? 0,
        note: ad.note ?? null,
      };
      if (ad.status === 'conflict') {
        a.conflictAmount += Number(ad.amount ?? 0);
      } else {
        a.adAmount += Number(ad.amount ?? 0);
      }
      a.adRecords.push(rec);
    }

    // 3) 产品级无投流确认
    for (const c of noAdRows) {
      const a = ensure(c.platformId, c.productId, c.productId != null ? prodNameMap.get(c.productId) : '全平台');
      a.noAd = true;
    }

    // 4) 计算统一投流状态（§六.1）：有效投流最高优先级，只要存在有效投流金额就显示「有投流」
    const productsOut: any[] = [];
    for (const a of agg.values()) {
      const platformNoAd = platformNoAdPids.has(a.platformId);
      const noAd = a.noAd || platformNoAd;
      if (a.adAmount > 0) {
        a.adStatus = 'has_ad';
        if (noAd) a.noAdConflict = true; // 存在无投流确认但仍有有效投流，供前端提示冲突
      } else if (noAd) {
        a.adStatus = 'no_ad';
      } else if (a.quantity > 0 || a.orders > 0) {
        a.adStatus = 'unconfirmed';
      } else {
        a.adStatus = 'not_applicable';
      }
      productsOut.push(a);
    }

    // 待映射投流（platformId 有值但无产品）单独列出
    const pending = adRows
      .filter((r) => r.status === 'pending')
      .map((r) => ({ id: r.id, platformId: r.platformId, productName: r.productName, sku: r.sku, amount: Number(r.amount ?? 0), note: r.note }));
    // 冲突隔离记录单独列出（跨产品）
    const conflicts = adRows
      .filter((r) => r.status === 'conflict')
      .map((r) => ({ id: r.id, platformId: r.platformId, productId: r.productId, productName: r.productName, sku: r.sku, amount: Number(r.amount ?? 0), note: r.note }));
    // 已作废记录单独列出（供前端「恢复」；作废记录不参与计算）
    const voidedRows = await this.skuAdCosts.find({ where: { month } });
    const voided = voidedRows
      .filter((r) => r.status === 'voided' || (r as any).voided === 1)
      .map((r) => ({ id: r.id, platformId: r.platformId, productId: r.productId, productName: r.productName, sku: r.sku, amount: Number(r.amount ?? 0), source: r.source, note: r.note }));

    const confirmedNoAdCount = noAdRows.filter((c) => c.productId != null).length;
    return {
      products: productsOut.sort((x, y) => (x.platformId - y.platformId) || ((y.productId ?? 0) - (x.productId ?? 0))),
      pending,
      conflicts,
      voided,
      totals: {
        productCount: productsOut.length,
        confirmedNoAd: confirmedNoAdCount,
      },
    };
  }

  /** 手动修改某平台某月数据（人工纠偏）：作为「调整层」叠加在原始流水上，不删除/覆盖原始流水 */
  async manualEditPlatformData(platformId: number, dto: ManualEditPlatformDataDto, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');

    const month = dto.month;
    // 当前原始流水总额（batch_id 非空，不含手工调整）
    const cur = await this.query(
      `SELECT
         COALESCE(SUM(CASE WHEN category_l1='revenue' THEN std_amount ELSE 0 END),0) AS revenue,
         COALESCE(SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END),0) AS refund,
         COALESCE(SUM(CASE WHEN category_l1='ad' THEN -std_amount ELSE 0 END),0) AS ad,
         COALESCE(SUM(CASE WHEN category_l1='other' THEN -std_amount ELSE 0 END),0) AS other
       FROM standard_flows
       WHERE platform_id = ? AND month = ? AND in_pnl = 1 AND batch_id IS NOT NULL`,
      [platformId, month],
    );
    const c = cur[0] ?? {};
    const curRevenue = Number(c.revenue ?? 0);
    const curRefund = Number(c.refund ?? 0);
    const curAd = Number(c.ad ?? 0);
    const curOther = Number(c.other ?? 0);

    // 删除旧的调整记录（不删原始流水）
    await this.query(
      `DELETE FROM standard_flows WHERE platform_id = ? AND month = ? AND batch_id IS NULL AND raw_type LIKE '手动调整-%'`,
      [platformId, month],
    );

    // 差额 = 用户目标值 - 当前原始值；物流不由这里管（来自云仓+充值+调整）
    const dRev = (dto.revenue ?? curRevenue) - curRevenue;
    const dRef = (dto.refund ?? curRefund) - curRefund;
    const dAd = (dto.adCost ?? curAd) - curAd;
    const dOther = (dto.otherCost ?? curOther) - curOther;

    const flows: Partial<StandardFlow>[] = [];
    const add = (categoryL1: string, categoryL2: string, stdAmount: number, rawType: string) => {
      if (!stdAmount || Math.abs(stdAmount) < 0.01) return;
      flows.push({
        platformId,
        month,
        direction: stdAmount >= 0 ? 'income' : 'expense',
        rawAmount: Math.abs(stdAmount),
        stdAmount,
        rawType,
        categoryL1,
        categoryL2,
        isTransfer: 0,
        inPnl: 1,
        batchId: null,
      });
    };
    add('revenue', '人工调整', dRev, '手动调整-收入');
    add('refund', '人工调整', -dRef, '手动调整-退款');
    add('ad', '人工调整', -dAd, '手动调整-投流');
    add('other', '人工调整', -dOther, '手动调整-其他');

    if (flows.length) {
      await this.standardFlows.save(flows.map((f) => this.standardFlows.create(f)));
    }

    // 更新数据完整状态（物流由云仓确认时设置，这里不动 has_logistics）
    const revenue = dto.revenue ?? curRevenue;
    const adCost = dto.adCost ?? curAd;
    const otherCost = dto.otherCost ?? curOther;
    const hasLogistics = await this.query(
      `SELECT COUNT(*) AS c FROM logistics_bills WHERE month = ? AND status = 'confirmed'`,
      [month],
    );
    await this.query('DELETE FROM data_status WHERE platform_id = ? AND month = ?', [platformId, month]);
    await this.query(
      'INSERT INTO data_status (platform_id, month, has_sales, has_ad, has_logistics, has_other) VALUES (?,?,?,?,?,?)',
      [platformId, month, revenue > 0 ? 1 : 0, adCost > 0 ? 1 : 0, Number(hasLogistics[0]?.c ?? 0) > 0 ? 1 : 0, otherCost > 0 ? 1 : 0],
    );

    return { success: true };
  }

  /** 销售对账列表：每个平台 ERP（聚水潭）与平台账单的销售额/退款额/差额 */
  async listReconciliations(month: string, user: AuthenticatedUser) {
    const pids = user.platformIds;
    if (!pids.length) return [];
    const inClause = this.in(pids);
    const erpRows = await this.query(
      `SELECT platform_id,
              SUM(seller_received) AS erpRevenue,
              SUM(CASE WHEN refund_status='成功退款' THEN buyer_paid
                       WHEN refund_status='部分退款成功' THEN MIN(order_refund_amount, buyer_paid)
                       ELSE 0 END) AS erpRefund,
              COUNT(DISTINCT online_order_no) AS erpOrders
       FROM jst_order_lines
       WHERE order_time LIKE ? AND platform_id IN (${inClause}) AND anomaly = 0
       GROUP BY platform_id`,
      [`${month}-%`, ...pids],
    );
    const billRows = await this.query(
      `SELECT platform_id,
              COALESCE(SUM(CASE WHEN category_l1='revenue' THEN std_amount ELSE 0 END),0) AS billRevenue,
              COALESCE(SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END),0) AS billRefund
       FROM standard_flows WHERE month = ? AND platform_id IN (${inClause}) AND in_pnl = 1
       GROUP BY platform_id`,
      [month, ...pids],
    );
    const saved = await this.reconciliations.find({ where: { month } });
    const savedMap = new Map(saved.map((r) => [r.platformId, r]));
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const erpMap = new Map(erpRows.map((r) => [Number(r.platform_id), r]));
    const billMap = new Map(billRows.map((r) => [Number(r.platform_id), r]));
    // 下月账单是否已上传（决定跨期核验是否可完成）
    const nextMonth = this.addMonths(month, 1);
    const nextBillRows = await this.query(
      `SELECT platform_id, COUNT(*) AS c FROM standard_flows
       WHERE month = ? AND platform_id IN (${inClause}) AND in_pnl = 1 AND category_l1 = 'revenue'
       GROUP BY platform_id`,
      [nextMonth, ...pids],
    );
    const nextBillMap = new Map(nextBillRows.map((r) => [Number(r.platform_id), Number(r.c) > 0]));

    return Promise.all(pids.map(async (pid) => {
      const e = erpMap.get(pid) ?? {};
      const b = billMap.get(pid) ?? {};
      const erpRevenue = Number(e.erpRevenue ?? 0);
      const erpRefund = Number(e.erpRefund ?? 0);
      const billRevenue = Number(b.billRevenue ?? 0);
      const billRefund = Number(b.billRefund ?? 0);
      const rec = savedMap.get(pid);
      return {
        platformId: pid,
        name: nameMap.get(pid) ?? '',
        erpRevenue,
        erpRefund,
        erpNet: Math.round((erpRevenue - erpRefund) * 100) / 100,
        erpOrders: Number(e.erpOrders ?? 0),
        billRevenue,
        billRefund,
        billNet: Math.round((billRevenue - billRefund) * 100) / 100,
        revenueDiff: Math.round((erpRevenue - billRevenue) * 100) / 100,
        refundDiff: Math.round((erpRefund - billRefund) * 100) / 100,
        status: rec?.status ?? 'pending',
        confirmedRevenue: rec?.confirmedRevenue ?? null,
        confirmedRefund: rec?.confirmedRefund ?? null,
        adjustReason: rec?.adjustReason ?? null,
        adjustedAt: rec?.adjustedAt ?? null,
        // 跨期核验状态（五态）：待下月账单 / 已可核验 / 有差异待确认 / 跨期核验完成 / 异常
        crossPeriodStatus: await this.crossPeriodStatus(pid, month, user),
        crossPeriod: await this.crossPeriodDetail(pid, month, user),
      };
    }));
  }

  /** 跨期核验五态：
   *  pending=待下月账单（下月账单尚未上传）
   *  ready=已可核验（下月账单已到，但存在无法匹配订单等待处理项）
   *  diff_pending=有差异待确认（匹配完成，但仍有未确认金额差异）
   *  completed=跨期核验完成（未结算=0、无法匹配=0、所有金额差异均已确认）
   *  exception=异常（解析失败/订单号缺失/金额无法计算）
   */
  private async crossPeriodStatus(platformId: number, month: string, user: AuthenticatedUser): Promise<string> {
    const d = await this.crossPeriodDetail(platformId, month, user);
    return d.status;
  }

  /** 跨期核验详情：五态 + 匹配/未匹配/差异数量，供主列表、提醒与自动核验记录复用 */
  async crossPeriodDetail(platformId: number, month: string, user: AuthenticatedUser) {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    try {
      const nextMonth = this.addMonths(month, 1);
      const nextBill = await this.query(
        `SELECT COUNT(*) AS c FROM standard_flows WHERE month = ? AND platform_id = ? AND in_pnl = 1 AND category_l1 = 'revenue'`,
        [nextMonth, platformId],
      );
      if (!Number(nextBill[0]?.c ?? 0)) {
        // 无下月账单 → 待下月账单，附上仍未结算的跨期订单数
        const bridge = await this.reconciliationBridge(platformId, month, user);
        return {
          status: 'pending',
          month,
          nextMonth,
          unsettledCount: bridge.erpUnsettledExternalCount ?? 0,
          crossPendingCount: bridge.crossPendingCount ?? bridge.erpUnsettledExternalCount ?? 0,
          matchedCount: 0,
          unmatchedCount: 0,
          diffCount: 0,
          unconfirmedDiffCount: 0,
          crossAmountDiff: 0,
        };
      }
      const bridge = await this.reconciliationBridge(platformId, month, user);
      const diff = await this.reconciliationDiff(platformId, month, user, false);
      const unmatched = bridge.crossUnmatchedCount ?? 0;
      const unsettled = bridge.crossUnsettledCount ?? 0;
      const unconfirmed = diff.unconfirmedCount ?? 0;
      // 状态由「未确认差异」驱动：无法匹配订单（下月账单为 0）也属于差异，可确认后闭环；确认后不再停留待处理
      let status: string;
      if (unconfirmed > 0) status = 'diff_pending'; // 有未确认差异（含无法匹配订单）
      else status = 'completed'; // 全部差异已确认（含无法匹配已确认）
      return {
        status,
        month,
        nextMonth,
        settledCount: bridge.crossSettledCount ?? 0,
        unsettledCount: unsettled,
        matchedCount: bridge.crossSettledCount ?? 0,
        unmatchedCount: unmatched,
        diffCount: diff.totalCount ?? 0,
        unconfirmedDiffCount: unconfirmed,
        crossAmountDiff: r2(bridge.crossAmountDiff ?? 0),
      };
    } catch {
      return { status: 'exception', month, nextMonth: this.addMonths(month, 1), matchedCount: 0, unmatchedCount: 0, diffCount: 0, unconfirmedDiffCount: 0, crossAmountDiff: 0 };
    }
  }

  /** 跨期核验提醒列表：销售对账页面待办区域 + 菜单角标共用。
   *  只返回需要用户行动的「待办」项（已可核验/有差异待确认/异常）；
   *  「待下月账单」「跨期核验完成」为信息态，不进入待办，避免多余展示与数量不一致。 */
  async reconcileReminders(user: AuthenticatedUser) {
    const pids = user.platformIds;
    if (!pids.length) return { reminders: [], total: 0 };
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    // 最近 3 个月：上月、本月、下月（下月通常无 ERP 数据，仅用于展示待核验量）
    const now = new Date();
    const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const months = [this.addMonths(thisMonth, -2), this.addMonths(thisMonth, -1), thisMonth];
    const reminders: any[] = [];
    for (const month of months) {
      for (const pid of pids) {
        const d = await this.crossPeriodDetail(pid, month, user);
        if (d.status === 'ready') {
          reminders.push({
            platformId: pid,
            platformName: nameMap.get(pid) ?? '',
            month,
            status: 'ready',
            level: 'warning',
            text: `${month} ${nameMap.get(pid) ?? ''}跨期核验有 ${d.unmatchedCount} 单无法匹配，待处理。`,
            unmatchedCount: d.unmatchedCount,
          });
        } else if (d.status === 'diff_pending') {
          reminders.push({
            platformId: pid,
            platformName: nameMap.get(pid) ?? '',
            month,
            status: 'diff_pending',
            level: 'warning',
            text: `${month} ${nameMap.get(pid) ?? ''}跨期核验有 ${d.unconfirmedDiffCount} 笔金额差异待确认（差异合计 ${d.crossAmountDiff} 元）。`,
            unconfirmedDiffCount: d.unconfirmedDiffCount,
            crossAmountDiff: d.crossAmountDiff,
          });
        } else if (d.status === 'exception') {
          reminders.push({
            platformId: pid,
            platformName: nameMap.get(pid) ?? '',
            month,
            status: 'exception',
            level: 'error',
            text: `${month} ${nameMap.get(pid) ?? ''}跨期核验异常，请检查订单号或金额数据。`,
          });
        }
      }
    }
    return { reminders, total: reminders.length };
  }

  /** 自动触发跨期核验：新月份平台账单上传并确认后调用。自动匹配/计算，无差异自动完成，有差异进入待确认。 */
  async triggerCrossPeriodVerification(platformId: number, triggerMonth: string, user: AuthenticatedUser, sourceBatch?: string) {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const prevMonth = this.addMonths(triggerMonth, -1);
    const d = await this.crossPeriodDetail(platformId, prevMonth, user);
    await this.verifications.save(this.verifications.create({
      platformId,
      month: prevMonth,
      triggerMonth,
      status: d.status,
      matchedCount: d.matchedCount ?? 0,
      unmatchedCount: d.unmatchedCount ?? 0,
      diffCount: d.diffCount ?? 0,
      unconfirmedDiffCount: d.unconfirmedDiffCount ?? 0,
      crossAmountDiff: r2(d.crossAmountDiff ?? 0),
      ruleVersion: 1,
      sourceBatch: sourceBatch ?? null,
      executedBy: user.userId,
    }));
    return { success: true, ...d, month: prevMonth };
  }

  /** 跨期核验运行记录（验收测试 14：保留执行时间/批次/匹配数量/差异数量/规则版本） */
  async listVerifications(platformId?: number, month?: string) {
    const qb = this.verifications.createQueryBuilder('v').orderBy('v.id', 'DESC');
    if (platformId) qb.andWhere('v.platformId = :pid', { pid: platformId });
    if (month) qb.andWhere('v.month = :month', { month });
    const list = await qb.getMany();
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return list.map((v) => ({ ...v, platformName: nameMap.get(v.platformId) ?? '' }));
  }

  /** 保存销售对账确认：正式值 = 确认后的销售金额 − 确认后的退款金额 */
  async saveReconciliation(
    platformId: number,
    month: string,
    dto: { revenue?: number; refund?: number; adjustReason?: string; adjustLog?: any },
    user: AuthenticatedUser,
  ) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const revenue = dto.revenue ?? 0;
    const refund = dto.refund ?? 0;
    // 大额差异必须有差异原因：ERP 与平台账单存在差额时，无明细解释不允许直接确认
    if (!dto.adjustReason) {
      const snap = await this.computeReconcileSnapshot(platformId, month);
      const revenueDiff = Math.abs(Number(snap.erpRevenue) - Number(snap.billRevenue));
      const refundDiff = Math.abs(Number(snap.erpRefund) - Number(snap.billRefund));
      if (revenueDiff > 0.01 || refundDiff > 0.01) {
        throw new BadRequestException('聚水潭 ERP 与平台账单存在差额（销售/退款），必须填写差异原因后才能确认');
      }
    }
    const data = {
      platformId,
      month,
      confirmedRevenue: revenue,
      confirmedRefund: refund,
      status: 'confirmed',
      adjustReason: dto.adjustReason ?? null,
      adjustLog: dto.adjustLog ? JSON.stringify(dto.adjustLog) : null,
      adjustedBy: user.userId,
      adjustedAt: new Date(),
    };
    const existing = await this.reconciliations.findOne({ where: { platformId, month } });
    if (existing) {
      await this.reconciliations.update(existing.id, data);
    } else {
      const snap = await this.computeReconcileSnapshot(platformId, month);
      await this.reconciliations.save(this.reconciliations.create({ ...snap, ...data }));
    }
    // 销售对账确认导致平台净销售额变化时，自动重算当月「按净销售额/贡献毛利比例」的工资分摊（工资总额不变）
    try {
      await this.salaryService.recalculateMonthAllocations(month);
    } catch (e) {
      // 工资分摊重算失败不应阻塞对账确认本身
    }
    return { success: true };
  }

  /** 撤销销售对账确认：删除确认记录，平台回到「待入账」状态（不删除原始流水，可重新确认/重新查找问题） */
  async removeReconciliation(platformId: number, month: string, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const existing = await this.reconciliations.findOne({ where: { platformId, month } });
    if (!existing) throw new NotFoundException('该平台该月份尚未确认入账，无需撤销');
    await this.reconciliations.delete(existing.id);
    // 撤销确认后净销售额口径回到未确认状态，自动重算工资分摊（工资总额不变）
    try {
      await this.salaryService.recalculateMonthAllocations(month);
    } catch (e) {
      // 工资分摊重算失败不应阻塞撤销确认本身
    }
    return { success: true };
  }

  /** 聚水潭 ERP 组成明细：解释「源表卖家实收合计」与「系统纳入统计」的差额（异常/线下/无SKU等） */
  async erpAudit(month: string, user: AuthenticatedUser) {
    const pids = user.platformIds;
    if (!pids.length) return [];
    const inClause = this.in(pids);
    const rows = await this.query(
      `SELECT t.platform_id,
              COALESCE(SUM(t.order_seller),0) AS sourceReceived,
              COALESCE(SUM(CASE WHEN t.anomaly = 0 THEN (t.order_seller) ELSE 0 END),0) AS includedIncome,
              COALESCE(SUM(CASE WHEN t.anomaly = 1 THEN t.order_seller ELSE 0 END),0) AS excludedAnomaly,
              COALESCE(SUM(CASE WHEN t.platform_id IS NULL THEN t.order_seller ELSE 0 END),0) AS excludedOffline,
              COALESCE(SUM(CASE WHEN t.anomaly = 0 THEN t.order_seller ELSE 0 END),0) AS includedReceived,
              COUNT(*) AS lineCount,
              COALESCE(SUM(CASE WHEN t.anomaly = 1 THEN 1 ELSE 0 END),0) AS anomalyLines
       FROM (
         SELECT platform_id, online_order_no,
                MAX(seller_received) AS order_seller,
                SUM(buyer_paid) AS order_buyer,
                MAX(anomaly) AS anomaly
         FROM jst_order_lines WHERE order_time LIKE ?
         GROUP BY platform_id, online_order_no
       ) t
       GROUP BY t.platform_id`,
      [`${month}-%`],
    );
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const result: any[] = [];
    for (const r of rows) {
      const pid = r.platform_id != null ? Number(r.platform_id) : null;
      const includedReceived = Number(r.includedReceived ?? 0);
      const sourceReceived = Number(r.sourceReceived ?? 0);
      result.push({
        platformId: pid,
        name: pid != null ? nameMap.get(pid) ?? '' : '线下/未匹配平台',
        sourceReceived: Math.round(sourceReceived * 100) / 100,
        includedIncome: pid != null ? Math.round(Number(r.includedIncome ?? 0) * 100) / 100 : 0,
        includedReceived: Math.round(includedReceived * 100) / 100,
        excludedAnomaly: Math.round(Number(r.excludedAnomaly ?? 0) * 100) / 100,
        // 卖家实收为0回退买家实付的补差
        fallbackBuyerPaid: pid != null ? Math.round((Number(r.includedIncome ?? 0) - includedReceived) * 100) / 100 : 0,
        diff: Math.round((sourceReceived - includedReceived) * 100) / 100,
        lineCount: Number(r.lineCount ?? 0),
        anomalyLines: Number(r.anomalyLines ?? 0),
      });
    }
    return result;
  }

  /** 销售对账桥接：按订单号匹配 ERP（下单月）与平台账单（资金月），拆分跨期差异。
   *  本轮 §4：订单号必须规范化为「纯平台外部订单号」后再匹配/计数，合并订单展开去重，
   *  保证 8 月 218 内部订单 = 219 唯一外部订单 = 9 月结算 219（不再是 220）。 */
  async reconciliationBridge(platformId: number, month: string, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const r2 = (n: number) => Math.round(n * 100) / 100;
    // ERP 订单（下单月，按订单号去重卖家实收）
    const erpOrders = await this.query(
      `SELECT online_order_no AS orderNo, MAX(seller_received) AS seller
       FROM jst_order_lines
       WHERE order_time LIKE ? AND platform_id = ? AND anomaly = 0 AND online_order_no IS NOT NULL
       GROUP BY online_order_no`,
      [`${month}-%`, platformId],
    );
    // 平台账单商品销售入账（资金月，按订单号汇总 商品销售收入 + 平台补贴/优惠券收入）
    const billOrders = await this.query(
      `SELECT order_no AS orderNo, SUM(std_amount) AS amount
       FROM standard_flows
       WHERE month = ? AND platform_id = ? AND in_pnl = 1
         AND category_l1 = 'revenue' AND category_l2 IN ('商品销售收入','平台补贴/优惠券收入')
         AND order_no IS NOT NULL
       GROUP BY order_no`,
      [month, platformId],
    );

    // 规范化：ERP 内部订单 → 唯一外部订单号（拆分逗号/分号、去店铺前缀、去引号空格、去重）
    const erpCanonical = new Map<string, number>(); // 外部订单号 → 卖家实收（合并订单取整单）
    const internalToSeller = new Map<string, number>();
    let dedupRemoved = 0;
    for (const r of erpOrders) {
      const raw = String(r.orderNo ?? '');
      const fragments = this.splitOrderFragments(raw);
      const canonical = this.normalizeExternalOrderNo(raw);
      dedupRemoved += fragments.length - canonical.length;
      internalToSeller.set(raw, Number(r.seller ?? 0));
      for (const c of canonical) {
        erpCanonical.set(c, Math.max(erpCanonical.get(c) ?? 0, Number(r.seller ?? 0)));
      }
    }
    // 账单订单号同样规范化（账单通常是纯订单号，但合并/前缀也可能出现）
    const billCanonical = new Map<string, number>();
    for (const r of billOrders) {
      for (const c of this.normalizeExternalOrderNo(r.orderNo)) {
        billCanonical.set(c, (billCanonical.get(c) ?? 0) + Number(r.amount ?? 0));
      }
    }

    const erpInternalCount = erpOrders.length;
    const erpExternalCount = erpCanonical.size;

    // 同月匹配：按唯一外部订单号（不再是原始拼接串）
    let matchedAmount = 0;
    let matchedCount = 0;
    const matchedOrderNos: string[] = [];
    const matchedInternal = new Set<string>();
    for (const [orderNo, billAmt] of billCanonical) {
      if (erpCanonical.has(orderNo)) {
        matchedAmount += erpCanonical.get(orderNo)!;
        matchedCount += 1;
        matchedOrderNos.push(orderNo);
      }
    }
    // 未结算 = ERP 有但本月账单没有的外部订单号
    const unsettledExternal: string[] = [];
    const unsettledInternal = new Set<string>();
    for (const r of erpOrders) {
      const canonical = this.normalizeExternalOrderNo(r.orderNo);
      if (!canonical.length) continue;
      const settled = canonical.some((c) => billCanonical.has(c));
      if (!settled) unsettledInternal.add(String(r.orderNo));
    }
    for (const [orderNo] of erpCanonical) {
      if (!billCanonical.has(orderNo)) unsettledExternal.push(orderNo);
    }

    const erpTotal = Array.from(internalToSeller.values()).reduce((a, x) => a + x, 0);
    const billGoodsRevenue = Array.from(billCanonical.values()).reduce((a, x) => a + x, 0);
    const erpUnsettled = r2(unsettledExternal.reduce((a, o) => a + (erpCanonical.get(o) ?? 0), 0));
    const billPrevious = r2(
      Array.from(billCanonical).filter(([o]) => !erpCanonical.has(o)).reduce((a, [, amt]) => a + amt, 0),
    );

    // 跨期核验：未结算外部订单号在下一个月账单里结算了多少（§4.5 未结算/无法匹配/完全匹配 + 金额差异核验）
    const nextMonth = this.addMonths(month, 1);
    const nextBillOrders = await this.query(
      `SELECT order_no AS orderNo, SUM(std_amount) AS amount FROM standard_flows
       WHERE month = ? AND platform_id = ? AND in_pnl = 1
         AND category_l1 = 'revenue' AND category_l2 IN ('商品销售收入','平台补贴/优惠券收入')
         AND order_no IS NOT NULL
       GROUP BY order_no`,
      [nextMonth, platformId],
    );
    const nextBillSet = new Set<string>();
    const nextBillAmount = new Map<string, number>();
    for (const r of nextBillOrders) {
      const amt = Number(r.amount ?? 0);
      for (const c of this.normalizeExternalOrderNo(r.orderNo)) {
        nextBillSet.add(c);
        nextBillAmount.set(c, (nextBillAmount.get(c) ?? 0) + amt);
      }
    }
    // 下月账单是否已上传：没有下月收入流水时，未结算订单只能「待下月核验」，不能判为「无法匹配」
    const nextMonthBillExists = nextBillOrders.length > 0;
    let crossSettledCount = 0;
    let crossSettledAmount = 0;
    const crossUnmatched: string[] = [];
    for (const o of unsettledExternal) {
      if (nextBillSet.has(o)) {
        crossSettledCount += 1;
        crossSettledAmount += nextBillAmount.get(o) ?? 0;
      } else if (nextMonthBillExists) crossUnmatched.push(o);
    }

    // 平台费用返还及其他收入（收入中非商品销售的部分）
    const feeReturnRow = await this.query(
      `SELECT COALESCE(SUM(std_amount),0) AS feeReturn
       FROM standard_flows
       WHERE month = ? AND platform_id = ? AND in_pnl = 1 AND category_l1 = 'revenue'
         AND category_l2 NOT IN ('商品销售收入','平台补贴/优惠券收入')`,
      [month, platformId],
    );
    const feeReturn = Number(feeReturnRow[0]?.feeReturn ?? 0);
    const billTotal = billGoodsRevenue + feeReturn;

    return {
      platformId,
      erpTotal: r2(erpTotal),
      erpOrderCount: erpOrders.length,
      erpInternalCount,
      erpExternalCount,
      // 内外订单号数量净差 = 唯一外部订单数 − ERP 内部订单数（负数表示多笔内部记录归并到较少唯一外部订单号）
      externalInternalDiff: erpExternalCount - erpInternalCount,
      mergedExpandDiff: erpExternalCount - erpInternalCount, // 兼容旧字段名
      dedupRemovedCount: dedupRemoved,
      matchedAmount: r2(matchedAmount),
      matchedCount,
      matchedOrderNos,
      erpUnsettled,
      erpUnsettledCount: unsettledInternal.size,
      erpUnsettledExternalCount: unsettledExternal.length,
      billPrevious,
      billPreviousCount: billCanonical.size - matchedCount,
      crossSettledCount,
      crossSettledAmount: r2(crossSettledAmount),
      crossAmountDiff: r2(erpUnsettled - crossSettledAmount),
      crossPendingCount: nextMonthBillExists ? 0 : unsettledExternal.length - crossSettledCount,
      crossUnsettledCount: unsettledExternal.length - crossSettledCount,
      crossUnmatchedCount: crossUnmatched.length,
      nextMonthBillExists,
      billGoodsRevenue: r2(billGoodsRevenue),
      feeReturn: r2(feeReturn),
      billTotal: r2(billTotal),
    };
  }

  /**
   * 跨期金额差异逐单明细（本轮 §2.4）：按标准化外部订单号分别聚合 ERP 卖家实收与下月平台商品结算，
   * 逐单差额 = ERP 实收 − 平台结算。默认只返回差额 ≠ 0 的订单；`all=true` 返回全部已匹配订单。
   * 差异明细合计必须等于桥接里的 crossAmountDiff（35.30 元）。
   */
  async reconciliationDiff(platformId: number, month: string, user: AuthenticatedUser, all = false) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const nextMonth = this.addMonths(month, 1);
    // ERP 订单（下单月，按内部订单号去重卖家实收）
    const erpOrders = await this.query(
      `SELECT online_order_no AS orderNo, MAX(seller_received) AS seller
       FROM jst_order_lines
       WHERE order_time LIKE ? AND platform_id = ? AND anomaly = 0 AND online_order_no IS NOT NULL
       GROUP BY online_order_no`,
      [`${month}-%`, platformId],
    );
    // 平台当月账单（用于判定哪些订单已在本月结算）
    const billOrders = await this.query(
      `SELECT order_no AS orderNo, SUM(std_amount) AS amount
       FROM standard_flows
       WHERE month = ? AND platform_id = ? AND in_pnl = 1
         AND category_l1 = 'revenue' AND category_l2 IN ('商品销售收入','平台补贴/优惠券收入')
         AND order_no IS NOT NULL
       GROUP BY order_no`,
      [month, platformId],
    );
    // 平台下月账单（用于跨期结算金额对比）
    const nextBillOrders = await this.query(
      `SELECT order_no AS orderNo, SUM(std_amount) AS amount
       FROM standard_flows
       WHERE month = ? AND platform_id = ? AND in_pnl = 1
         AND category_l1 = 'revenue' AND category_l2 IN ('商品销售收入','平台补贴/优惠券收入')
         AND order_no IS NOT NULL
       GROUP BY order_no`,
      [nextMonth, platformId],
    );

    // 外部订单号 → ERP 内部订单号列表 + 卖家实收合计（合并订单展开，去重后累加）
    const erpByExternal = new Map<string, { internals: string[]; seller: number }>();
    for (const r of erpOrders) {
      const externals = this.normalizeExternalOrderNo(r.orderNo);
      if (!externals.length) continue;
      const seller = Number(r.seller ?? 0);
      for (const e of externals) {
        const cur = erpByExternal.get(e) ?? { internals: [], seller: 0 };
        if (!cur.internals.includes(String(r.orderNo))) cur.internals.push(String(r.orderNo));
        cur.seller += seller;
        erpByExternal.set(e, cur);
      }
    }
    // 当月已结算订单号集合
    const billSet = new Set<string>();
    for (const r of billOrders) {
      for (const e of this.normalizeExternalOrderNo(r.orderNo)) billSet.add(e);
    }
    // 下月结算金额（外部订单号 → 平台结算金额）
    const nextBillByExternal = new Map<string, number>();
    for (const r of nextBillOrders) {
      const amount = Number(r.amount ?? 0);
      for (const e of this.normalizeExternalOrderNo(r.orderNo)) {
        nextBillByExternal.set(e, (nextBillByExternal.get(e) ?? 0) + amount);
      }
    }

    const rows: any[] = [];
    for (const [orderNo, erp] of erpByExternal) {
      // 只对比「跨期订单」：当月未结算、下月结算的订单（§2.4 口径与桥接一致）
      if (billSet.has(orderNo)) continue;
      const billAmt = nextBillByExternal.get(orderNo) ?? 0;
      const diff = Math.round((erp.seller - billAmt) * 100) / 100;
      rows.push({
        externalOrderNo: orderNo,
        internalOrderNos: erp.internals,
        erpAmount: Math.round(erp.seller * 100) / 100,
        billAmount: Math.round(billAmt * 100) / 100,
        diff,
      });
    }

    // 只返回差额 ≠ 0 的（或全部）
    const diffs = all ? rows : rows.filter((r) => Math.abs(r.diff) > 0.005);
    // 已确认记录
    const confirmed = await this.diffConfirmations.find({ where: { month, platformId } });
    const confirmedMap = new Map(confirmed.map((c) => [c.externalOrderNo, c]));
    const totalDiff = Math.round(diffs.reduce((a, r) => a + r.diff, 0) * 100) / 100;
    const confirmedCount = diffs.filter((r) => confirmedMap.has(r.externalOrderNo)).length;
    return {
      platformId,
      month,
      nextMonth,
      totalDiff,
      totalCount: diffs.length,
      confirmedCount,
      unconfirmedCount: diffs.length - confirmedCount,
      allMatched: true,
      items: diffs.map((r) => {
        const c = confirmedMap.get(r.externalOrderNo);
        return { ...r, confirmed: !!c, reason: c?.reason ?? null, note: c?.note ?? null, confirmedBy: c?.confirmedBy ?? null, confirmedAt: c?.confirmedAt ?? null };
      }),
    };
  }

  /** 确认跨期金额差异（单条或批量同一原因），只记录解释，不修改原始金额 */
  async confirmReconciliationDiff(
    platformId: number,
    month: string,
    dto: { externalOrderNos: string[]; reason: string; note?: string },
    user: AuthenticatedUser,
  ) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    if (!dto.externalOrderNos?.length) throw new BadRequestException('请选择要确认的差异订单');
    if (!dto.reason) throw new BadRequestException('请选择差异原因');
    const diff = await this.reconciliationDiff(platformId, month, user, true);
    const byNo = new Map(diff.items.map((r) => [r.externalOrderNo, r]));
    for (const orderNo of dto.externalOrderNos) {
      const item = byNo.get(orderNo);
      if (!item) continue;
      const data = {
        month,
        platformId,
        externalOrderNo: orderNo,
        diffAmount: item.diff,
        reason: dto.reason,
        note: dto.note ?? null,
        confirmedBy: user.userId,
        confirmedAt: new Date(),
        ruleVersion: 1,
        sourceBatch: null,
      };
      const existing = await this.diffConfirmations.findOne({ where: { month, platformId, externalOrderNo: orderNo } });
      if (existing) await this.diffConfirmations.update(existing.id, data);
      else await this.diffConfirmations.save(this.diffConfirmations.create(data));
    }
    return { success: true };
  }

  /** 撤销跨期金额差异确认 */
  async revokeReconciliationDiff(platformId: number, month: string, externalOrderNo: string) {
    await this.diffConfirmations.delete({ month, platformId, externalOrderNo });
    return { success: true };
  }

  /** 订单号标准化：拆分逗号/分号、去掉「店铺编号:」前缀、去引号空格、去重。
   *  同时去掉天猫/支付宝账单的前缀（T200P… / CAE_POINT_…），只保留真实订单号用于匹配，不改变真实编号。 */
  private normalizeExternalOrderNo(raw: string): string[] {
    return String(raw ?? '')
      .split(/[,，;；]/)
      .map((s) =>
        s
          .replace(/^\d+:/, '')
          .replace(/['"`\s]/g, '')
          .replace(/^(T\d+P|CAE_POINT_)/, '')
          .trim(),
      )
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i);
  }

  /** 订单号拆分片段（不含去重，用于统计「重复订单号剔除」数量） */
  private splitOrderFragments(raw: string): string[] {
    return String(raw ?? '')
      .split(/[,，;；]/)
      .map((s) => s.replace(/^\d+:/, '').replace(/['"`\s]/g, '').trim())
      .filter(Boolean);
  }

  /** 确认本月无投流（区分「确实无投流」与「尚未提供投流数据」） */
  async saveNoAdConfirmation(platformId: number, month: string, note: string | undefined, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const existing = await this.noAdConfirmations.findOne({ where: { platformId, month } });
    if (existing) {
      await this.noAdConfirmations.update(existing.id, { confirmedBy: user.userId, note: note ?? null });
    } else {
      await this.noAdConfirmations.save(this.noAdConfirmations.create({ platformId, month, confirmedBy: user.userId, note: note ?? null }));
    }
    return { success: true };
  }

  /** 撤销「确认本月无投流」 */
  async removeNoAdConfirmation(platformId: number, month: string) {
    await this.noAdConfirmations.delete({ platformId, month });
    return { success: true };
  }

  // ---------- 产品级「确认无投流」（第十七轮 §6） ----------

  async listAdSpendConfirmations(month: string) {
    const list = await this.adSpendConfirmations.find({ where: { month }, order: { id: 'DESC' } });
    const platforms = await this.platforms.find();
    const pnameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return list.map((c) => ({
      ...c,
      platformName: pnameMap.get(c.platformId) ?? '',
      productName: c.productId != null ? prodMap.get(c.productId) ?? '' : '全平台',
    }));
  }

  async saveAdSpendConfirmation(platformId: number, month: string, productId: number | null, note: string | undefined, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    // 冲突检测：该产品（或全平台）该月已有正数投流记录时，提示冲突。
    // 匹配口径统一到 (月份, 平台, 标准产品大类)：记录可能只落到 skuId，需回溯到产品。
    const skuIdToProductId = new Map<number, number>();
    for (const s of await this.productSkus.find()) skuIdToProductId.set(s.id, s.productId);
    const spend = await this.skuAdCosts.find({ where: { month, platformId, status: 'confirmed' } });
    const conflict = spend.filter((s) => {
      if (Number(s.amount ?? 0) <= 0) return false;
      const recProductId = s.productId ?? (s.skuId != null ? skuIdToProductId.get(s.skuId) ?? null : null);
      return productId == null || recProductId === productId;
    });
    // §六.1：存在有效投流时不隔离、不静默保存无投流确认，而是返回冲突让用户处理（有投流优先级高于无投流）
    if (conflict.length) {
      return {
        success: false,
        conflict: true,
        conflictAmount: Math.round(conflict.reduce((a, x) => a + Number(x.amount ?? 0), 0) * 100) / 100,
        conflictRecords: conflict.map((s) => ({ id: s.id, productName: s.productName, sku: s.sku, account: s.account, amount: Number(s.amount ?? 0), note: s.note })),
      };
    }
    const existing = await this.adSpendConfirmations.findOne({ where: { month, platformId, productId: productId == null ? IsNull() : productId } });
    const data = {
      month,
      platformId,
      productId,
      status: 'confirmed',
      confirmedBy: user.userId,
      confirmedAt: new Date(),
      note: note ?? null,
      revokedAt: null,
      revokedBy: null,
    };
    if (existing) await this.adSpendConfirmations.update(existing.id, data);
    else await this.adSpendConfirmations.save(this.adSpendConfirmations.create(data));
    return { success: true, conflict: false };
  }

  async revokeAdSpendConfirmation(id: number) {
    const rec = await this.adSpendConfirmations.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('确认记录不存在');
    // 撤销无投流确认时，恢复因该确认被隔离的投流记录为「已确认」状态
    const conflicts = await this.skuAdCosts.find({ where: { month: rec.month, platformId: rec.platformId, status: 'conflict' } });
    for (const c of conflicts) {
      await this.skuAdCosts.update(c.id, { status: 'confirmed', note: (c.note ?? '').replace(/；?与无投流确认冲突，已隔离$/, '') || null });
    }
    await this.adSpendConfirmations.update(id, { status: 'revoked', revokedAt: new Date() });
    return { success: true };
  }

  // ---------- 分类规则管理 + 版本历史（第十七轮 §8.2） ----------

  async listStandardCategories() {
    return this.standardCategories.find({ order: { l1: 'ASC', sortOrder: 'ASC' } });
  }

  async listCategoryRules() {
    const rules = await this.categoryMappingRules.find({ order: { priority: 'ASC', version: 'DESC', id: 'DESC' } });
    const categories = await this.standardCategories.find();
    const catMap = new Map(categories.map((c) => [c.code, c.l2]));
    const platforms = await this.platforms.find();
    const pnameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return rules.map((r) => ({
      ...r,
      platformName: r.platformId != null ? pnameMap.get(r.platformId) ?? '' : '通用',
      categoryName: catMap.get(r.categoryCode) ?? r.categoryCode,
      effective: (r.effectiveFrom == null || r.effectiveFrom <= new Date().toISOString().slice(0, 10)) && (r.effectiveTo == null || r.effectiveTo >= new Date().toISOString().slice(0, 10)),
    }));
  }

  /** 新增规则（version 1）；编辑时关闭旧版（effectiveTo=今天）并生成新版本（version+1） */
  async saveCategoryRule(dto: {
    id?: number;
    platformId?: number | null;
    fileType?: string | null;
    rawType?: string | null;
    keywordPattern?: string | null;
    direction?: string | null;
    categoryCode: string;
    priority?: number;
    note?: string;
  }, user: AuthenticatedUser) {
    const today = new Date().toISOString().slice(0, 10);
    if (dto.id) {
      const old = await this.categoryMappingRules.findOne({ where: { id: dto.id } });
      if (!old) throw new NotFoundException('规则不存在');
      // 关闭旧版本（保留只读历史，失效日=昨天），生成新版本从今天生效
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      await this.categoryMappingRules.update(old.id, { effectiveTo: yesterday });
      return this.categoryMappingRules.save(
        this.categoryMappingRules.create({
          platformId: dto.platformId ?? old.platformId,
          fileType: dto.fileType ?? old.fileType,
          sheetType: null,
          rawType: dto.rawType ?? old.rawType,
          keywordPattern: dto.keywordPattern ?? old.keywordPattern,
          direction: dto.direction ?? old.direction,
          categoryCode: dto.categoryCode ?? old.categoryCode,
          priority: dto.priority ?? old.priority,
          effectiveFrom: today,
          effectiveTo: null,
          version: old.version + 1,
          enabled: 1,
          createdBy: user.userId,
          updatedBy: user.userId,
        }),
      );
    }
    return this.categoryMappingRules.save(
      this.categoryMappingRules.create({
        platformId: dto.platformId ?? null,
        fileType: dto.fileType ?? null,
        sheetType: null,
        rawType: dto.rawType ?? null,
        keywordPattern: dto.keywordPattern ?? null,
        direction: dto.direction ?? null,
        categoryCode: dto.categoryCode,
        priority: dto.priority ?? 100,
        effectiveFrom: null,
        effectiveTo: null,
        version: 1,
        enabled: 1,
        createdBy: user.userId,
        updatedBy: user.userId,
      }),
    );
  }

  async toggleCategoryRule(id: number, enabled: number) {
    const rule = await this.categoryMappingRules.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('规则不存在');
    await this.categoryMappingRules.update(id, { enabled });
    return this.listCategoryRules();
  }

  /** 某月各平台无投流确认状态 */
  async listNoAdConfirmations(month: string) {
    const list = await this.noAdConfirmations.find({ where: { month } });
    const users = await this.dataSource.query(`SELECT id, real_name FROM users`);
    const nameMap = new Map(users.map((u: any) => [Number(u.id), u.real_name || `#${u.id}`]));
    const platforms = await this.platforms.find();
    const pnameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return list.map((c) => ({
      ...c,
      platformName: pnameMap.get(c.platformId) ?? '',
      confirmedByName: nameMap.get(c.confirmedBy ?? -1) ?? '系统',
    }));
  }

  // ---------- 月度关账（第十六轮 §7） ----------

  /** 某月各平台关账状态 */
  async listMonthStatus(month: string) {
    const rows = await this.monthStatuses.find({ where: { month } });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const byPid = new Map(rows.map((r) => [r.platformId, r]));
    const global = byPid.get(0) ?? { status: 'uploading', closedAt: null, closedBy: null };
    const items = platforms.map((p) => ({
      platformId: p.id,
      platformName: p.name,
      status: byPid.get(p.id)?.status ?? 'uploading',
      closedAt: byPid.get(p.id)?.closedAt ?? null,
      closedBy: byPid.get(p.id)?.closedBy ?? null,
    }));
    return {
      month,
      globalStatus: global.status,
      platforms: items,
    };
  }

  /** 关账：固化当前正式结果 + 分类规则版本 + 文件指纹快照 */
  async closeMonth(month: string, platformId: number, user: AuthenticatedUser) {
    if (platformId !== 0 && !user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    // 快照：正式结果 + 来源文件 + 规则版本
    const snapshot: any = {};
    if (platformId === 0) {
      const ov = await this.overview(month, user);
      snapshot.summary = {
        totalNetRevenue: ov.totalNetRevenue,
        totalExpense: ov.totalExpense,
        totalNetProfit: ov.totalNetProfit,
      };
    } else {
      const p = await this.platformDetail(platformId, month, user);
      if (p) {
        const c = p.current;
        snapshot.summary = { revenue: c.revenue, refund: c.refund, netRevenue: c.netRevenue, totalExpense: c.totalExpense, netProfit: c.netProfit };
      }
    }
    const files = await this.dataSource.query(
      `SELECT id, file_name, file_hash, file_type FROM upload_records WHERE month = ? AND status = 'success'`,
      [month],
    );
    snapshot.files = files;
    snapshot.ruleVersionAt = new Date().toISOString();

    const data = {
      month,
      platformId,
      status: 'closed',
      snapshot: JSON.stringify(snapshot),
      closedBy: user.userId,
      closedAt: new Date(),
    };
    const existing = await this.monthStatuses.findOne({ where: { month, platformId } });
    if (existing) await this.monthStatuses.update(existing.id, data);
    else await this.monthStatuses.save(this.monthStatuses.create(data));
    return this.listMonthStatus(month);
  }

  /** 重新打开已关账月份（允许重算） */
  async reopenMonth(month: string, platformId: number) {
    const existing = await this.monthStatuses.findOne({ where: { month, platformId } });
    if (existing) {
      await this.monthStatuses.update(existing.id, { status: 'reopened' });
    } else {
      await this.monthStatuses.save(this.monthStatuses.create({ month, platformId, status: 'reopened' }));
    }
    return this.listMonthStatus(month);
  }

  /** 某平台某月的 ERP/平台原始值快照（首次确认时落库） */
  private async computeReconcileSnapshot(platformId: number, month: string) {
    const erpRow = await this.query(
      `SELECT SUM(seller_received) AS erpRevenue,
              SUM(CASE WHEN refund_status='成功退款' THEN buyer_paid
                       WHEN refund_status='部分退款成功' THEN MIN(order_refund_amount, buyer_paid)
                       ELSE 0 END) AS erpRefund,
              COUNT(DISTINCT online_order_no) AS erpOrders
       FROM jst_order_lines
       WHERE order_time LIKE ? AND platform_id = ? AND anomaly = 0`,
      [`${month}-%`, platformId],
    );
    const billRow = await this.query(
      `SELECT COALESCE(SUM(CASE WHEN category_l1='revenue' THEN std_amount ELSE 0 END),0) AS billRevenue,
              COALESCE(SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END),0) AS billRefund
       FROM standard_flows WHERE month = ? AND platform_id = ? AND in_pnl = 1`,
      [month, platformId],
    );
    const e = erpRow[0] ?? {};
    const b = billRow[0] ?? {};
    return {
      erpRevenue: Number(e.erpRevenue ?? 0),
      erpRefund: Number(e.erpRefund ?? 0),
      erpOrders: Number(e.erpOrders ?? 0),
      billRevenue: Number(b.billRevenue ?? 0),
      billRefund: Number(b.billRefund ?? 0),
      billOrders: 0,
    };
  }

  /** 计算指定月份各平台指标 */
  private async computePlatformMetrics(month: string, platformIds: number[]) {
    if (!platformIds.length) return [];
    const inClause = this.in(platformIds);

    // 资金流水（收入/退款/投流/物流/其他）
    const flowRows = await this.query(
      `SELECT platform_id,
         COALESCE(SUM(CASE WHEN category_l1='revenue' THEN std_amount ELSE 0 END),0) AS revenue,
         COALESCE(SUM(CASE WHEN category_l1='revenue' AND category_l2='商品销售收入' THEN std_amount ELSE 0 END),0) AS goodsRevenue,
         COALESCE(SUM(CASE WHEN category_l1='revenue' AND category_l2='平台补贴/优惠券收入' THEN std_amount ELSE 0 END),0) AS subsidy,
         COALESCE(SUM(CASE WHEN category_l1='revenue' AND category_l2 IN ('平台费用返还','分账返还') THEN std_amount ELSE 0 END),0) AS feeReturn,
         COALESCE(SUM(CASE WHEN category_l1='revenue' AND category_l2='申诉补回' THEN std_amount ELSE 0 END),0) AS appeal,
         COALESCE(SUM(CASE WHEN category_l1='refund' THEN -std_amount ELSE 0 END),0) AS refund,
         COALESCE(SUM(CASE WHEN category_l1='refund' AND category_l2='商品退款' THEN -std_amount ELSE 0 END),0) AS goodsRefund,
         COALESCE(SUM(CASE WHEN category_l1='refund' AND category_l2='优惠券退款扣回' THEN -std_amount ELSE 0 END),0) AS couponRefund,
         COALESCE(SUM(CASE WHEN category_l1='ad' AND (batch_id IS NOT NULL OR raw_type <> '手动调整-投流') THEN -std_amount ELSE 0 END),0) AS ad,
         COALESCE(SUM(CASE WHEN category_l1='logistics' THEN -std_amount ELSE 0 END),0) AS flowLogistics,
         COALESCE(SUM(CASE WHEN category_l1='logistics' AND batch_id IS NOT NULL THEN -std_amount ELSE 0 END),0) AS platformBillLogistics,
         COALESCE(SUM(CASE WHEN category_l1='logistics' AND category_l2='平台充值/起件费' THEN -std_amount ELSE 0 END),0) AS manualRechargeFee,
         COALESCE(SUM(CASE WHEN category_l1='logistics' AND batch_id IS NULL AND (category_l2 IS NULL OR category_l2 <> '平台充值/起件费') THEN -std_amount ELSE 0 END),0) AS manualAdjustLogistics,
         COALESCE(SUM(CASE WHEN category_l1='other' THEN -std_amount ELSE 0 END),0) AS other,
         COALESCE(SUM(CASE WHEN category_l1='other' AND category_l2 IN ('平台服务费/技术服务费','佣金/达人推广','运费险','月付贴息','消费者体验提升计划','淘金币服务费','内容推广费','支付手续费','积分返点/平台权益费') THEN -std_amount ELSE 0 END),0) AS platformFee,
         COALESCE(SUM(CASE WHEN category_l1='other' AND (category_l2 IS NULL OR category_l2 NOT IN ('平台服务费/技术服务费','佣金/达人推广','运费险','月付贴息','消费者体验提升计划','淘金币服务费','内容推广费','支付手续费','积分返点/平台权益费')) THEN -std_amount ELSE 0 END),0) AS afterSalesCost
       FROM standard_flows
       WHERE month = ? AND platform_id IN (${inClause}) AND in_pnl = 1
       GROUP BY platform_id`,
      [month, ...platformIds],
    );
    // 非损益资金划转：区分「充值流入」（收入方向）与「提现流出」（支出方向），充值不计入提现金额
    const transferRows = await this.query(
      `SELECT platform_id,
              COALESCE(SUM(CASE WHEN direction = 'income' THEN std_amount ELSE 0 END),0) AS rechargeInflow,
              COALESCE(SUM(CASE WHEN direction = 'expense' THEN -std_amount ELSE 0 END),0) AS withdrawal
       FROM standard_flows WHERE month = ? AND platform_id IN (${inClause}) AND is_transfer = 1
         AND (source_file_role IS NULL OR source_file_role <> '汇总核验')
       GROUP BY platform_id`,
      [month, ...platformIds],
    );
    // 云仓物流唯一正确口径 = 快递价格 + 操作费（不做补差/单号费用抵扣；「其他」待确认行不计入任何平台）
    const erpRows = await this.query(
      `SELECT e.platform_id,
              SUM(e.express_fee) AS cloudExpressFee,
              SUM(e.operation_fee) AS cloudOperationFee,
              SUM(e.express_fee + e.operation_fee) AS erpLogistics
       FROM erp_orders e
       WHERE e.ship_month = ? AND e.platform_id IN (${inClause}) AND e.pending = 0
       GROUP BY e.platform_id`,
      [month, ...platformIds],
    );
    // 云仓账单确认状态：本月是否存在未确认入账的批次
    const cloudBillRows = await this.query(
      `SELECT COUNT(*) AS pendingCount FROM logistics_bills WHERE month = ? AND status != 'confirmed'`,
      [month],
    );
    const cloudBillPending = Number(cloudBillRows[0]?.pendingCount ?? 0) > 0;
    // 云仓拦截入库费按平台分摊（默认公共=不摊，用户可手工/按单量比例分摊）
    const interceptRows = await this.query(
      `SELECT a.platform_id, SUM(a.amount) AS interceptFee
       FROM logistics_intercept_allocations a
       JOIN logistics_bills b ON b.id = a.bill_id
       WHERE b.month = ? AND a.platform_id IN (${inClause})
       GROUP BY a.platform_id`,
      [month, ...platformIds],
    );
    // 聚水潭订单：订单量（按线上订单号去重）+ 商品销量
    const jstRows = await this.query(
      `SELECT platform_id, COUNT(DISTINCT online_order_no) AS orders, SUM(quantity) AS quantity
       FROM jst_order_lines WHERE ship_date LIKE ? AND platform_id IN (${inClause})
       GROUP BY platform_id`,
      [`${month}-%`, ...platformIds],
    );
    // 工资分摊
    const salaryRows = await this.query(
      `SELECT sa.platform_id, SUM(sa.amount) salaryCost
       FROM salary_allocations sa JOIN salary_data sd ON sd.id = sa.salary_id
       WHERE sd.month = ? AND sa.platform_id IN (${inClause}) GROUP BY sa.platform_id`,
      [month, ...platformIds],
    );
    // 商品成本（聚水潭订单 SKU × 单位成本）
    const costMap = await this.computeProductCost(month, platformIds);
    // 单品投流（sku_ad_costs）按平台合计：与 standard_flows 的「投流」同构成平台投流（商品推广报表 vs 平台账单，两者不同源不重复）
    const skuAdRows = await this.resolveSkuAdCosts(month);
    const skuAdByPlatform = new Map<number, number>();
    for (const a of skuAdRows) {
      if (a.status === 'conflict' || a.platformId == null) continue;
      skuAdByPlatform.set(a.platformId, (skuAdByPlatform.get(a.platformId) ?? 0) + Number(a.amount ?? 0));
    }
    // 销售对账确认结果
    const reconciliationRows = await this.reconciliations.find({ where: { month } });
    const reconcileMap = new Map(reconciliationRows.map((r) => [r.platformId, r]));
    // 确认本月无投流
    const noAdRows = await this.noAdConfirmations.find({ where: { month } });
    const noAdMap = new Map(noAdRows.map((r) => [r.platformId, r]));

    const allPlatforms = await this.platforms.find();
    const visible = allPlatforms.filter((p) => platformIds.includes(p.id));
    const flowMap = new Map(flowRows.map((r) => [Number(r.platform_id), r]));
    const transferMap = new Map(transferRows.map((r) => [Number(r.platform_id), r]));
    const erpMap = new Map(erpRows.map((r) => [Number(r.platform_id), r]));
    const interceptMap = new Map(interceptRows.map((r) => [Number(r.platform_id), r]));
    const jstMap = new Map(jstRows.map((r) => [Number(r.platform_id), r]));
    const salaryMap = new Map(salaryRows.map((r) => [Number(r.platform_id), r]));

    // 遍历所有可见平台（无数据的平台也展示，供缺失提醒）
    return visible.map((platform) => {
      const f = flowMap.get(platform.id) ?? {};
      const tr = transferMap.get(platform.id) ?? {};
      const erp = erpMap.get(platform.id) ?? {};
      const jst = jstMap.get(platform.id) ?? {};
      const sa = salaryMap.get(platform.id) ?? {};

      const rec = reconcileMap.get(platform.id);
      const reconciled = rec?.status === 'confirmed';
      // 正式销售额/退款额 = 确认后的值；未确认平台保持原始值仅展示，不进入正式经营数据
      let revenue = Number(f.revenue ?? 0);
      let refund = Number(f.refund ?? 0);
      if (reconciled && rec!.confirmedRevenue != null) {
        revenue = Number(rec!.confirmedRevenue);
        refund = Number(rec!.confirmedRefund ?? 0);
      }
      const subsidy = Number(f.subsidy ?? 0);
      const couponRefund = Number(f.couponRefund ?? 0);
      // 收入二级类目直接来自流水分类（商品销售收入/平台补贴/平台费用返还/申诉补回），
      // 不再用「总收入 − 补贴」倒推，避免把费用返还、申诉补回并入「商品销售收入」。
      const goodsRevenue = Number(f.goodsRevenue ?? 0);
      const feeReturn = Number(f.feeReturn ?? 0);
      const appeal = Number(f.appeal ?? 0);
      const goodsRefund = Number(f.goodsRefund ?? 0);
      // 兜底：其余收入/退款归入「其他」（运费收入、费用退回、人工调整等）
      const otherRevenue = Math.round((revenue - goodsRevenue - subsidy - feeReturn - appeal) * 100) / 100;
      const otherRefund = Math.round((refund - goodsRefund - couponRefund) * 100) / 100;
      const netRevenue = Math.round((revenue - refund) * 100) / 100;
      const costInfo = costMap.get(platform.id) ?? { productCost: 0, missingCostSkus: [], details: [] };
      // 未完成销售对账确认的平台：商品成本不进入展示（避免出现「没有收入对应的成本」，如 10 月尚无正式月度账却有发货成本）
      const productCost = reconciled ? costInfo.productCost : 0;
      const adCost = Number(f.ad ?? 0) + (skuAdByPlatform.get(platform.id) ?? 0);
      const flowLogistics = Number(f.flowLogistics ?? 0);
      const platformBillLogistics = Number(f.platformBillLogistics ?? 0);
      const manualRechargeFee = Number(f.manualRechargeFee ?? 0);
      const manualAdjustLogistics = Number(f.manualAdjustLogistics ?? 0);
      const cloudExpressFee = Number(erp.cloudExpressFee ?? 0);
      const cloudOperationFee = Number(erp.cloudOperationFee ?? 0);
      const inter = interceptMap.get(platform.id) ?? {};
      const cloudInterceptFee = Number(inter.interceptFee ?? 0);
      const erpLogistics = Number(erp.erpLogistics ?? 0) + cloudInterceptFee;
      const logisticsCost = flowLogistics + erpLogistics;
      const otherCost = Number(f.other ?? 0);
      const platformFee = Number(f.platformFee ?? 0);
      const afterSalesCost = Number(f.afterSalesCost ?? 0);
      const salaryCost = Number(sa.salaryCost ?? 0);
      // 经营总支出（五大类统一口径）= 商品成本 + 投流费用 + 物流费用 + 其他费用 + 工资分摊
      // （platformFee / afterSalesCost 只是「其他费用」的下钻拆分，二者之和 = otherCost）
      const totalExpense = productCost + adCost + logisticsCost + otherCost + salaryCost;
      const withdrawal = Number(tr.withdrawal ?? 0);
      const rechargeInflow = Number(tr.rechargeInflow ?? 0);
      const p = calcProfit(netRevenue, productCost, adCost, logisticsCost, otherCost, salaryCost);

      return {
        platformId: platform.id,
        code: platform.code,
        name: platform.name,
        reconciled,
        noAdConfirmed: noAdMap.has(platform.id),
        revenue,
        refund,
        netRevenue,
        goodsRevenue,
        subsidy,
        feeReturn,
        appeal,
        otherRevenue,
        goodsRefund,
        couponRefund,
        otherRefund,
        orders: Number(jst.orders ?? 0),
        quantity: Number(jst.quantity ?? 0),
        productCostComplete: costInfo.missingCostSkus.length === 0,
        missingCostSkus: costInfo.missingCostSkus,
        cloudBillPending,
        adCost,
        logisticsCost,
        flowLogistics,
        platformBillLogistics,
        manualRechargeFee,
        manualAdjustLogistics,
        erpLogistics,
        cloudExpressFee,
        cloudOperationFee,
        cloudInterceptFee,
        otherCost,
        platformFee,
        afterSalesCost,
        withdrawal,
        rechargeInflow,
        totalExpense,
        salaryCost,
        ...p,
      };
    });
  }

  /** 经营总支出下钻：类目金额 + 占比 + 来源平台 + 工资独立明细 */
  async expenseBreakdown(month: string, _user: AuthenticatedUser) {
    const platforms = await this.platforms.find();
    const pids = platforms.map((p) => p.id);
    const metrics = await this.computePlatformMetrics(month, pids);
    const r2 = (n: number) => Math.round(n * 100) / 100;

    const sums = { productCost: 0, adCost: 0, logisticsCost: 0, otherCost: 0, salaryCost: 0 };
    for (const m of metrics) {
      sums.productCost += m.productCost ?? 0;
      sums.adCost += m.adCost ?? 0;
      sums.logisticsCost += m.logisticsCost ?? 0;
      sums.otherCost += m.otherCost ?? 0;
      sums.salaryCost += m.salaryCost ?? 0;
    }
    const total = sums.productCost + sums.adCost + sums.logisticsCost + sums.otherCost + sums.salaryCost;
    const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 10000) / 100);

    // 可下钻明细数量
    const [flowCnt] = await this.query(
      `SELECT SUM(CASE WHEN category_l1='ad' THEN 1 ELSE 0 END) adCnt,
              SUM(CASE WHEN category_l1='logistics' THEN 1 ELSE 0 END) logiCnt,
              SUM(CASE WHEN category_l1='other' THEN 1 ELSE 0 END) otherCnt
       FROM standard_flows WHERE month = ? AND in_pnl = 1`,
      [month],
    );
    const [erpCnt] = await this.query(
      `SELECT COUNT(*) c FROM erp_orders WHERE ship_month = ? AND pending = 0`,
      [month],
    );
    const [salCnt] = await this.query(
      `SELECT COUNT(DISTINCT employee_id) c FROM salary_data WHERE month = ?`,
      [month],
    );
    const [costCnt] = await this.query(
      `SELECT COUNT(DISTINCT CONCAT(platform_id, '_', sku)) c FROM jst_order_lines
       WHERE ship_date LIKE ? AND sku IS NOT NULL AND anomaly = 0`,
      [`${month}-%`],
    );
    const skuAdCnt = (await this.resolveSkuAdCosts(month)).filter((a) => a.status !== 'conflict' && a.platformId != null).length;

    const categories = [
      { key: 'productCost', category: '商品成本', amount: r2(sums.productCost), pct: pct(sums.productCost), source: '聚水潭订单 × SKU 成本', allocated: false, detailCount: Number(costCnt?.c ?? 0) },
      { key: 'adCost', category: '投流费用', amount: r2(sums.adCost), pct: pct(sums.adCost), source: '平台账单 + 单品投流', allocated: false, detailCount: Number(flowCnt?.adCnt ?? 0) + skuAdCnt },
      { key: 'logisticsCost', category: '物流费用', amount: r2(sums.logisticsCost), pct: pct(sums.logisticsCost), source: '平台账单 + 云仓物流', allocated: false, detailCount: Number(flowCnt?.logiCnt ?? 0) + Number(erpCnt?.c ?? 0) },
      { key: 'otherCost', category: '其他费用', amount: r2(sums.otherCost), pct: pct(sums.otherCost), source: '平台账单（平台费/佣金/公益/售后等）', allocated: false, detailCount: Number(flowCnt?.otherCnt ?? 0) },
      { key: 'salaryCost', category: '工资分摊', amount: r2(sums.salaryCost), pct: pct(sums.salaryCost), source: '工资表（按确认净销售额分摊）', allocated: true, detailCount: Number(salCnt?.c ?? 0) },
    ];

    // 工资独立明细
    const [sal] = await this.query(
      `SELECT SUM(base_salary) baseSalary, SUM(commission) commission, SUM(bonus) bonus,
              SUM(insurance) insurance, SUM(other) other, SUM(total) total
       FROM salary_data WHERE month = ?`,
      [month],
    );
    const salAlloc = await this.query(
      `SELECT sa.platform_id, SUM(sa.amount) amount
       FROM salary_allocations sa JOIN salary_data sd ON sd.id = sa.salary_id
       WHERE sd.month = ? GROUP BY sa.platform_id`,
      [month],
    );
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const salaryTotal = Number(sal?.total ?? 0);
    const salaryByPlatform = salAlloc.map((r: any) => ({
      platformId: Number(r.platform_id),
      name: nameMap.get(Number(r.platform_id)) ?? '',
      amount: r2(Number(r.amount ?? 0)),
    }));
    const salaryAllocated = salaryByPlatform.reduce((s, r) => s + r.amount, 0);
    const salary = {
      total: r2(salaryTotal),
      baseSalary: r2(Number(sal?.baseSalary ?? 0)),
      commission: r2(Number(sal?.commission ?? 0)),
      bonus: r2(Number(sal?.bonus ?? 0)),
      insurance: r2(Number(sal?.insurance ?? 0)),
      other: r2(Number(sal?.other ?? 0)),
      allocated: r2(salaryAllocated),
      unallocated: r2(salaryTotal - salaryAllocated),
      byPlatform: salaryByPlatform,
    };

    return {
      month,
      total: r2(total),
      categories,
      salary,
      platforms: metrics.map((m) => ({
        platformId: m.platformId,
        name: m.name,
        productCost: r2(m.productCost ?? 0),
        adCost: r2(m.adCost ?? 0),
        logisticsCost: r2(m.logisticsCost ?? 0),
        otherCost: r2(m.otherCost ?? 0),
        salaryCost: r2(m.salaryCost ?? 0),
        totalExpense: r2(m.totalExpense ?? 0),
      })),
    };
  }

  /** 构建 SKU 解析器：直接匹配（sku 大小写不敏感）+ 平台别名匹配 */
  private async buildSkuResolver(): Promise<{
    bySku: Map<string, ProductSku>;
    byAlias: Map<string, ProductSku>;
    byProductName: Map<string, number>;
    byProductNameSku: Map<string, ProductSku>;
  }> {
    const skus = await this.productSkus.find();
    const bySku = new Map(skus.map((s) => [s.sku.toLowerCase(), s]));
    const aliases = await this.skuAliases.find();
    const bySkuId = new Map(skus.map((s) => [s.id, s]));
    const byAlias = new Map<string, ProductSku>();
    const byProductName = new Map<string, number>();
    const byProductNameSku = new Map<string, ProductSku>();
    for (const a of aliases) {
      const s = a.skuId != null ? bySkuId.get(a.skuId) : undefined;
      if (s) byAlias.set(`${a.platformId ?? ''}_${a.platformSku}`, s);
      // 产品级映射（商品名 → 产品，SKU 待补充）：platformProductName 命中
      if (a.platformProductName && a.productId != null && a.status === 'mapped') {
        byProductName.set(`${a.platformId ?? ''}_${a.platformProductName}`, a.productId);
        // 名称级映射也用于成本解析：优先用别名指定的规格，否则用该产品下第一个启用规格
        const skuForName = s ?? skus.find((x) => x.productId === a.productId && x.status === 1);
        if (skuForName) byProductNameSku.set(`${a.platformId ?? ''}_${a.platformProductName}`, skuForName);
      }
    }
    return { bySku, byAlias, byProductName, byProductNameSku };
  }

  /** 价格/成本版本解析：按 skuId 分组（生效日升序） */
  private async buildPriceResolver(): Promise<Map<number, SkuPriceVersion[]>> {
    const versions = await this.priceVersions.find({ order: { effectiveFrom: 'ASC' } });
    const map = new Map<number, SkuPriceVersion[]>();
    for (const v of versions) {
      if (!map.has(v.skuId)) map.set(v.skuId, []);
      map.get(v.skuId)!.push(v);
    }
    return map;
  }

  /** 取某 sku 在 asOf（YYYY-MM-DD）生效的版本（平台专属优先，其次通用）；无版本返回 null */
  private resolvePrice(
    versions: SkuPriceVersion[] | undefined,
    asOf: string,
    platformId?: number,
  ): SkuPriceVersion | null {
    if (!versions || !versions.length) return null;
    const active = versions.filter(
      (v) => v.effectiveFrom <= asOf && (v.effectiveTo == null || v.effectiveTo >= asOf),
    );
    const platformSpecific = platformId != null ? active.filter((v) => v.platformId === platformId) : [];
    const general = active.filter((v) => v.platformId == null);
    const pool = platformSpecific.length ? platformSpecific : general;
    return pool.length ? pool[pool.length - 1] : null;
  }

  /**
   * 按聚水潭订单（规格 SKU × 规格成本）计算各平台当月商品成本。
   * 通过 product_skus 的 sku 匹配（大小写不敏感）+ SKU 别名匹配，单位成本 = 规格产品成本 + 包材成本。
   * 缺少成本的 SKU 单独记录，不允许把缺失当成 0。
   */
  private async computeProductCost(
    month: string,
    pids: number[],
  ): Promise<Map<number, { productCost: number; missingCostSkus: string[]; details: any[] }>> {
    const result = new Map<number, { productCost: number; missingCostSkus: string[]; details: any[] }>();
    if (!pids.length) return result;

    const rows = await this.query(
      `SELECT j.platform_id, j.sku, j.product_name,
              SUM(j.quantity) AS quantity,
              COUNT(DISTINCT j.online_order_no) AS orderCount
       FROM jst_order_lines j
       WHERE j.ship_date LIKE ? AND j.platform_id IN (${this.in(pids)})
       GROUP BY j.platform_id, j.sku, j.product_name`,
      [`${month}-%`, ...pids],
    );

    const { bySku, byAlias, byProductNameSku } = await this.buildSkuResolver();
    const priceMap = await this.buildPriceResolver();
    const products = await this.products.find();
    const productNameMap = new Map(products.map((p) => [p.id, p.name]));

    for (const r of rows) {
      const pid = Number(r.platform_id);
      const baseSku = String(r.sku ?? '');
      const productName = String(r.product_name ?? '');
      const quantity = Number(r.quantity ?? 0);
      const orderCount = Number(r.orderCount ?? 0);
      // 平台别名优先，其次直接匹配，最后按商品名级映射回退（解决 sku 为空的「已映射未生效」）
      let sku = byAlias.get(`${pid}_${baseSku}`) ?? bySku.get(baseSku.toLowerCase());
      if (!sku && productName) {
        sku = byProductNameSku.get(`${pid}_${productName}`) ?? undefined;
      }
      const version = sku ? this.resolvePrice(priceMap.get(sku.id), `${month}-01`, pid) : null;
      const unitCost = sku
        ? version
          ? Number(version.cost ?? 0) + Number(version.processingFee ?? 0) + Number(version.packingCost ?? 0)
          : Number(sku.cost ?? 0) + Number(sku.processingFee ?? 0) + Number(sku.packingCost ?? 0)
        : null;

      const entry = result.get(pid) ?? { productCost: 0, missingCostSkus: [], details: [] as any[] };
      if (unitCost == null || !sku) {
        entry.missingCostSkus.push(baseSku || productName || '(未命名SKU)');
        entry.details.push({
          baseSku: baseSku || null,
          productName: productName || null,
          quantity,
          orderCount,
          unitCost: null,
          hasCost: false,
          totalCost: 0,
          conversionFactor: null,
        });
      } else {
        const totalCost = quantity * unitCost;
        entry.productCost += totalCost;
        entry.details.push({
          baseSku: sku.sku,
          productName: productName || null,
          quantity,
          orderCount,
          unitCost,
          hasCost: true,
          totalCost,
          conversionFactor: sku.conversionFactor,
          productId: sku.productId,
          displayName: productNameMap.get(sku.productId) ?? null,
        });
      }
      result.set(pid, entry);
    }
    // 缺失 SKU 去重（同一 SKU 因商品名不同会重复出现）
    for (const entry of result.values()) {
      entry.missingCostSkus = Array.from(new Set(entry.missingCostSkus));
    }
    return result;
  }

  private async loadConfigs(): Promise<Map<string, ProfitConfig>> {
    const configs = await this.profitConfigs.find({ where: { dimension: 'month' } });
    return new Map(configs.map((c) => [`${c.platformId}_${c.dimension}`, c]));
  }

  private async loadDataStatus(month: string, pids: number[]): Promise<Map<number, any>> {
    if (!pids.length) return new Map();
    const rows = await this.query(
      `SELECT platform_id, has_sales, has_ad, has_logistics, has_other
       FROM data_status WHERE month = ? AND platform_id IN (${this.in(pids)})`,
      [month, ...pids],
    );
    return new Map(rows.map((r) => [Number(r.platform_id), r]));
  }

  private missingComponents(status?: any, m?: any): string[] {
    // 无 data_status 记录时按实际金额判断，避免重解析导入的平台被误判为「全部缺失」
    if (!status) status = {};
    const missing: string[] = [];
    // 完整性按实际数据判断：上传标志或实际金额任一存在即算「已有数据」，避免已有物流/费用时误报「缺少」
    if (!Number(status.has_sales) && !(m && (m.netRevenue > 0 || m.revenue > 0))) missing.push(COMPONENT_LABELS.sales);
    if (!Number(status.has_ad) && !(m && m.adCost > 0) && !(m && m.noAdConfirmed)) missing.push(COMPONENT_LABELS.ad);
    if (!Number(status.has_logistics) && !(m && m.logisticsCost > 0)) missing.push(COMPONENT_LABELS.logistics);
    if (!Number(status.has_other) && !(m && m.otherCost > 0)) missing.push(COMPONENT_LABELS.other);
    return missing;
  }

  private query(sql: string, params: any[]): Promise<any[]> {
    return this.dataSource.query(sql, params);
  }

  private in(ids: number[]): string {
    return ids.map(() => '?').join(',');
  }

  private addMonths(month: string, delta: number): string {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}

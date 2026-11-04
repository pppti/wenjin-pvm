import { ProfitConfig } from '../../database/entities/profit-config.entity';

/**
 * 统一三层利润公式：
 * 净销售额 = 收入 - 退款
 * 销售毛利 = 净销售额 - 商品成本
 * 贡献毛利 = 销售毛利 - 投流 - 物流 - 其他直接成本（平台费用）
 * 经营净利润 = 贡献毛利 - 工资分摊
 */
export function calcProfit(
  netRevenue: number,
  productCost: number,
  adCost: number,
  logisticsCost: number,
  otherCost: number,
  salaryCost: number,
) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const salesGross = r2(netRevenue - productCost);
  const contribution = r2(salesGross - adCost - logisticsCost - otherCost);
  const netProfit = r2(contribution - salaryCost);
  return {
    productCost,
    salesGross,
    contribution,
    // 兼容旧字段：毛利/毛利率 对应「贡献毛利/贡献毛利率」
    grossProfit: contribution,
    netProfit,
    salesGrossMargin: netRevenue > 0 ? salesGross / netRevenue : 0,
    contributionMargin: netRevenue > 0 ? contribution / netRevenue : 0,
    grossMargin: netRevenue > 0 ? contribution / netRevenue : 0,
    netMargin: netRevenue > 0 ? netProfit / netRevenue : 0,
  };
}

/** 根据警戒线判断预警等级：normal / warning / severe / unconfigured */
export function alertLevel(
  margins: {
    salesGrossMargin: number | null;
    contributionMargin: number | null;
    netMargin: number | null;
  },
  cfg?: ProfitConfig | null,
): 'normal' | 'warning' | 'severe' | 'unconfigured' {
  // 未配置或未确认的警戒线不触发预警
  if (!cfg || cfg.confirmed !== 1) return 'unconfigured';

  // 已确认但未设置任何「警戒/严重」阈值：无法判断正常/预警，应显示未配置而非正常
  const hasThreshold = [
    cfg.salesGrossSevere, cfg.salesGrossWarning,
    cfg.contributionSevere, cfg.contributionWarning,
    cfg.netSevere, cfg.netWarning,
  ].some((v) => v != null);
  if (!hasThreshold) return 'unconfigured';

  const rows = [
    { actual: margins.salesGrossMargin, severe: cfg.salesGrossSevere, warning: cfg.salesGrossWarning },
    { actual: margins.contributionMargin, severe: cfg.contributionSevere, warning: cfg.contributionWarning },
    { actual: margins.netMargin, severe: cfg.netSevere, warning: cfg.netWarning },
  ];
  for (const r of rows) {
    if (r.severe != null && r.actual != null && r.actual < r.severe) return 'severe';
  }
  for (const r of rows) {
    if (r.warning != null && r.actual != null && r.actual < r.warning) return 'warning';
  }
  return 'normal';
}

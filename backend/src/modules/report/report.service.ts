import { Injectable } from '@nestjs/common';
import { SummaryService } from '../summary/summary.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

const LEVEL_TEXT: Record<string, string> = {
  normal: '正常', warning: '预警', severe: '严重预警',
  uncalculated: '未计算', unconfigured: '未配置', incomplete: '数据不完整',
};
const pct = (v: number | null) => (v != null ? `${(v * 100).toFixed(2)}%` : '未计算');

@Injectable()
export class ReportService {
  constructor(private readonly summaryService: SummaryService) {}

  async monthly(month: string, user: AuthenticatedUser) {
    return this.summaryService.overview(month, user);
  }

  async exportCsv(month: string, user: AuthenticatedUser): Promise<string> {
    const overview = await this.summaryService.overview(month, user);
    // 金额四舍五入到 2 位小数，与界面 fmtMoney 一致，避免浮点尾数
    const money = (v: any) => (v == null || v === '' ? '' : (Math.round(Number(v) * 100) / 100).toFixed(2));
    // 表头与 Report 页月度表格列完全一致（见 frontend/src/pages/Report.tsx 的 columns）
    const header = [
      '平台', '销售收入', '退款', '净收入', '产品成本', '投流', '物流',
      '其他', '提现', '工资分摊', '毛利', '净利', '毛利率', '净利率', '状态',
    ];
    const platforms = overview.platforms ?? [];
    const rows = platforms.map((p: any) => [
      p.name, money(p.revenue), money(p.refund), money(p.netRevenue), money(p.productCost), money(p.adCost),
      money(p.logisticsCost), money(p.otherCost), money(p.withdrawal), money(p.salaryCost),
      money(p.grossProfit), money(p.netProfit),
      pct(p.grossMargin), pct(p.netMargin),
      LEVEL_TEXT[p.alertLevel] ?? '',
    ]);

    // 合计行：对每一列金额求和（与表格各平台行相加一致），毛利率/净利率按合计金额重算
    const sum = (k: string) => platforms.reduce((a, p) => a + (Number(p[k]) || 0), 0);
    const sumRevenue = sum('revenue');
    const sumRefund = sum('refund');
    const sumNetRevenue = sum('netRevenue');
    const sumGrossProfit = sum('grossProfit');
    const sumNetProfit = sum('netProfit');
    const totals = [
      '合计',
      money(sumRevenue), money(sumRefund), money(sumNetRevenue), money(sum('productCost')), money(sum('adCost')),
      money(sum('logisticsCost')), money(sum('otherCost')), money(sum('withdrawal')), money(sum('salaryCost')),
      money(sumGrossProfit), money(sumNetProfit),
      pct(sumNetRevenue > 0 ? sumGrossProfit / sumNetRevenue : null),
      pct(sumNetRevenue > 0 ? sumNetProfit / sumNetRevenue : null),
      '',
    ];

    const csv = [header, ...rows, totals].map((r) => r.map(quote).join(',')).join('\r\n');
    return '﻿' + csv;
  }

  /** 季度/年度汇总（只读已确认月度数据），与总看板一致 */
  async period(type: 'quarter' | 'year', year: number, quarter: number | undefined, user: AuthenticatedUser) {
    return this.summaryService.periodSummary(type, year, quarter, user);
  }

  /** 季度/年度导出 CSV */
  async exportPeriodCsv(type: 'quarter' | 'year', year: number, quarter: number | undefined, user: AuthenticatedUser): Promise<string> {
    const summary = await this.summaryService.periodSummary(type, year, quarter, user);
    const incomplete = !summary.complete ? '（数据不完整）' : '';
    const lines: string[] = [];
    const title = type === 'quarter' ? `PVM经营季报 ${year}-Q${quarter}` : `PVM经营年报 ${year}`;
    lines.push(`${title}${incomplete}`);
    lines.push('');
    lines.push('一、汇总指标');
    const t = summary.total;
    lines.push(['销售收入', t.revenue].map(quote).join(','));
    lines.push(['退款', t.refund].map(quote).join(','));
    lines.push(['净销售额', t.netRevenue].map(quote).join(','));
    lines.push(['商品成本', t.productCost].map(quote).join(','));
    lines.push(['投流费用', t.adCost].map(quote).join(','));
    lines.push(['物流费用', t.logisticsCost].map(quote).join(','));
    lines.push(['其他费用', t.otherCost].map(quote).join(','));
    lines.push(['工资', t.salaryCost].map(quote).join(','));
    lines.push(['经营总支出', t.totalExpense].map(quote).join(','));
    lines.push(['销售毛利', t.salesGross].map(quote).join(','));
    lines.push(['贡献毛利', t.contribution].map(quote).join(','));
    lines.push(['经营利润', t.netProfit].map(quote).join(','));
    lines.push(['销售毛利率', pct(t.salesGrossMargin)].map(quote).join(','));
    lines.push(['贡献毛利率', pct(t.contributionMargin)].map(quote).join(','));
    lines.push(['经营利润率', pct(t.netMargin)].map(quote).join(','));
    lines.push('');
    lines.push('二、各平台对比');
    lines.push(['平台', '净销售额', '经营利润', '净利率'].map(quote).join(','));
    for (const p of summary.platforms) {
      lines.push([p.name, p.netRevenue, p.netProfit, pct(p.netMargin)].map(quote).join(','));
    }
    lines.push('');
    lines.push('三、各月明细');
    lines.push(['月份', '净销售额', '经营总支出', '经营利润'].map(quote).join(','));
    for (const m of summary.monthRows) {
      lines.push([m.month, m.netRevenue, m.totalExpense, m.netProfit].map(quote).join(','));
    }
    lines.push('');
    if (!summary.complete) {
      lines.push(`纳入月份：${summary.months.filter((m: string) => !summary.missingMonths.includes(m)).join('、') || '无'}`);
      lines.push(`未纳入（未确认）月份：${summary.missingMonths.join('、')}`);
    }
    return '﻿' + lines.join('\r\n');
  }
}

function quote(v: any): string {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

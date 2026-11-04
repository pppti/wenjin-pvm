/** 字段别名表：用于把各平台账单的表头自动映射到标准字段 */
export const FIELD_SYNONYMS: Record<string, string[]> = {
  // 特殊列
  platform: ['平台名称', '所属平台'],
  product: ['商品名称', '商品编码', '产品名称', '货品名称', '货品编码'],
  category: ['账务类型', '动账场景', '业务类型', '类型', '项目'],
  detail: ['备注', '业务描述'],
  flowNo: ['账务流水号', '动账流水号', '业务流水号', '资金流水号'],
  orderNo: ['商户订单号', '关联订单号', '平台单号', '订单号'],
  date: ['发生时间', '下单时间', '订单流入时间', '结算时间', '动账时间', '完成时间', '日期', '时间'],
  income: ['收入金额'],
  expense: ['支出金额'],
  amount: ['动账金额', '金额（人民币）'],
  // 平面字段
  revenue: ['销售收入', '成交收入', '销售额', '成交金额', '支付金额', '货款'],
  refund: ['退款金额', '售后退款', '仅退款'],
  adCost: ['投流费用', '投流', '广告费', '广告投放', '推广费', '消耗', '直通车'],
  logisticsCost: ['快递价格', '操作费', '运费', '物流费用', '仓储费', '配送费'],
  otherCost: ['平台佣金', '买手佣金', '花呗分期手续费', '佣金', '技术服务费', '技术费', '分账', '收费', '手续费', '罚款'],
  withdrawal: ['提现', '提现金额', '提现额'],
  totalExpense: ['总支出', '总费用', '支出合计', '费用合计'],
  orders: ['订单数', '订单量', '成交订单', '订单笔数'],
  avgOrderValue: ['客单价', '件单价'],
};

export interface FieldMapping {
  [field: string]: string | string[];
}

const norm = (s: string) => (s || '').replace(/\s/g, '');

/** 根据表头自动推断字段映射；同一字段可映射多个列（如物流的"快递价格"+"操作费"） */
export function autoMapFields(headers: string[]): FieldMapping {
  const mapping: FieldMapping = {};
  const assign = (field: string, header: string) => {
    if (!mapping[field]) mapping[field] = header;
    else if (Array.isArray(mapping[field])) (mapping[field] as string[]).push(header);
    else mapping[field] = [mapping[field] as string, header];
  };

  const specials: Record<string, string[]> = {
    platform: FIELD_SYNONYMS.platform,
    product: FIELD_SYNONYMS.product,
    category: FIELD_SYNONYMS.category,
    detail: FIELD_SYNONYMS.detail,
    flowNo: FIELD_SYNONYMS.flowNo,
    orderNo: FIELD_SYNONYMS.orderNo,
    date: FIELD_SYNONYMS.date,
    income: FIELD_SYNONYMS.income,
    expense: FIELD_SYNONYMS.expense,
    amount: FIELD_SYNONYMS.amount,
  };
  const flatKeys = [
    'revenue', 'refund', 'adCost', 'logisticsCost', 'otherCost',
    'withdrawal', 'totalExpense', 'orders', 'avgOrderValue',
  ];

  for (const header of headers) {
    const h = norm(header);
    let matched = false;
    for (const [field, syns] of Object.entries(specials)) {
      if (syns.some((s) => h === norm(s) || h.includes(norm(s)))) {
        assign(field, header);
        matched = true;
        break;
      }
    }
    if (matched) continue;
    for (const field of flatKeys) {
      if (FIELD_SYNONYMS[field].some((s) => h.includes(norm(s)))) {
        assign(field, header);
        break;
      }
    }
  }
  return mapping;
}

/** 按关键词自动归类支出类型（手动录入用） */
export function classifyExpenseKeyword(
  keyword: string,
): 'ad' | 'logistics' | 'withdrawal' | 'other' {
  const k = norm(keyword);
  if (/提现/.test(k)) return 'withdrawal';
  if (/投流|广告|推广|直通车|千川|消耗/.test(k)) return 'ad';
  if (/物流|快递|运费|仓储|配送|操作费/.test(k)) return 'logistics';
  return 'other';
}

/**
 * 两段式归类支出：先按自定义规则，再按大类目（类型/业务类型/动账场景/项目），
 * 再按详细内容（备注/业务描述）细分，同类合并，剩余归「其他」。
 */
export function classifyExpenseCategory(
  category: string,
  detail?: string,
  customRules?: Map<string, string>,
): 'withdrawal' | 'refund' | 'ad' | 'logistics' | 'other' {
  const c = norm(category);
  const d = norm(detail || '');
  // 自定义规则优先（用户自己填写的关键词）
  if (customRules) {
    for (const [kw, cat] of customRules.entries()) {
      const k = norm(kw);
      if (k && (c.includes(k) || d.includes(k))) return cat as any;
    }
  }
  // 内置大类目
  if (/提现/.test(c)) return 'withdrawal';
  if (/退款|售后|仅退款/.test(c)) return 'refund';
  if (/投流|广告|推广|直通车|千川/.test(c)) return 'ad';
  if (/物流|快递|运费|仓储|配送|操作费/.test(c)) return 'logistics';
  // 详细内容细分（如"转账"大类下的细分情况）
  if (/提现/.test(d)) return 'withdrawal';
  if (/退款|售后|仅退款/.test(d)) return 'refund';
  if (/投流|广告|推广|直通车|千川/.test(d)) return 'ad';
  if (/物流|快递|运费|仓储|配送|操作费/.test(d)) return 'logistics';
  return 'other';
}

/** 平台名称别名，便于模糊匹配（含聚水潭订单的「平台站点/订单来源」值） */
const PLATFORM_ALIASES: Record<string, string[]> = {
  tmall: ['天猫', '淘宝', '天猫超市', '淘特', '手机'],
  pinduoduo: ['拼多多', 'PDD', 'PINDUODUO'],
  douyin: ['抖音', '抖店', '抖音小店', '头条放心购', 'TOUTIAOFXG'],
  xiaohongshu: ['小红书', 'RED', '小红书商城', 'XIAOHS'],
};

/** 把平台名称/编码模糊匹配到平台 ID（支持带后缀的，如"拼多多旗舰店"） */
export function matchPlatformName(
  value: string,
  platforms: Array<{ id: number; code: string; name: string }>,
): number | null {
  const v = norm(value);
  if (!v) return null;
  for (const p of platforms) {
    const aliases = PLATFORM_ALIASES[p.code] || [p.name];
    if (aliases.some((a) => v.includes(norm(a)) || norm(a).includes(v))) return p.id;
  }
  return null;
}

/** 判断是否为汇总行（合计/总计/小计/净收益/净收入等计算出来的总行，导入时必须排除） */
export function isSummaryRow(row: Record<string, any>): boolean {
  return Object.values(row).some((v) => {
    const s = String(v ?? '').trim();
    return ['合计', '总计', '小计', '净收益', '净收入', '净额', '总计净收益'].includes(s);
  });
}

/** 把金额类单元格转成数字 */
export function toNumber(v: any): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = parseFloat(String(v).replace(/[,，¥￥元\s]/g, ''));
  return isNaN(n) ? 0 : n;
}

const pad = (x: number) => String(x).padStart(2, '0');

/** Excel 1900 日期序号 → "YYYY-MM-DD HH:mm:ss"（按 naive 时间，不做时区偏移） */
export function excelSerialToDate(n: number): string | null {
  if (!isFinite(n) || n <= 0) return null;
  const days = Math.floor(n);
  const totalSeconds = Math.round((n - days) * 86400);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  // 1899-12-30 为 Excel 1900 日期系统纪元
  const date = new Date(Date.UTC(1899, 11, 30) + days * 86400000);
  if (isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** 规范化时间：Excel 序号（数字或纯数字字符串）转文本日期；其余原样返回字符串 */
export function normalizeDateTime(v: any): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 19).replace('T', ' ');
  const s = String(v).trim();
  if (s === '') return null;
  // 纯数字（含小数）→ 视为 Excel 日期序号
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const converted = excelSerialToDate(parseFloat(s));
    if (converted) return converted;
  }
  return s;
}

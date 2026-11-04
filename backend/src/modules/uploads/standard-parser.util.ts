import * as crypto from 'crypto';
import { isSummaryRow, normalizeDateTime, toNumber } from './field-mapping.util';

/** 聚水潭订单明细唯一键（§3）：优先 内部订单号+子订单编号，缺失回退 线上订单号+线上子订单编号+款号 */
export function buildJstUniqueKey(r: { internalOrderNo?: string | null; onlineOrderNo?: string | null; subOrderNo?: string | null; sku?: string | null }): string {
  const io = String(r.internalOrderNo ?? '').trim();
  const ono = String(r.onlineOrderNo ?? '').trim();
  const so = String(r.subOrderNo ?? '').trim();
  const sku = String(r.sku ?? '').trim();
  const composite = io ? `内部:${io}|子:${so}` : `线上:${ono}|子:${so}|款:${sku}`;
  return crypto.createHash('sha256').update(composite).digest('hex').slice(0, 32);
}

/** 文件类型识别结果 */
export interface FileTypeDetection {
  fileType: string; // erp / tmall / pinduoduo / douyin / xiaohongshu / unknown
  platformCode: string | null;
  confidence: number;
}

/** 文件指纹（字段特征） */
const FINGERPRINTS: Array<{ fileType: string; platformCode: string | null; keywords: string[] }> = [
  { fileType: 'jst_order', platformCode: null, keywords: ['内部订单号', '线上订单号', '平台站点', '款号', '卖家实收'] },
  { fileType: 'erp', platformCode: null, keywords: ['商品编码', '平台单号', '快递价格', '操作费', '平台名称', '商品名称', '物流单号'] },
  { fileType: 'tmall', platformCode: 'tmall', keywords: ['账务流水号', '业务流水号', '商户订单号', '业务类型'] },
  { fileType: 'pinduoduo', platformCode: 'pinduoduo', keywords: ['商户订单号', '账务类型', '业务描述'] },
  { fileType: 'douyin_insurance', platformCode: 'douyin', keywords: ['保险单号', '动账流水号', '关联子订单号'] },
  { fileType: 'douyin', platformCode: 'douyin', keywords: ['动账流水号', '关联订单号', '动账场景', '账户方向'] },
  // 抖音 39 列主账（含订单结算明细字段）：动账时间/动账金额/动账场景/订单实付应结/平台服务费/佣金/站外推广费
  { fileType: 'douyin', platformCode: 'douyin', keywords: ['动账金额', '动账场景', '订单实付应结', '平台服务费', '佣金', '站外推广费', '计费类型'] },
  { fileType: 'xiaohongshu', platformCode: 'xiaohongshu', keywords: ['项目', '金额（人民币）'] },
  { fileType: 'xiaohongshu', platformCode: 'xiaohongshu', keywords: ['订单号', '交易类型', '动账金额', '平台佣金'] },
  { fileType: 'xiaohongshu', platformCode: 'xiaohongshu', keywords: ['结算期间', '净收益', '订单销售', '第三方商家结算单'] },
  // 小红书 Sheet3「其他服务款」：业务款项/业务单号/结算账户/动账金额/佣金金额
  { fileType: 'xiaohongshu_service', platformCode: 'xiaohongshu', keywords: ['业务款项', '业务单号', '结算账户'] },
  // 天猫微信支付账单：商家昵称/支付流水号/主订单id/子订单id/入帐类型
  { fileType: 'tmall_wechat', platformCode: 'tmall', keywords: ['支付流水号', '主订单id', '入帐类型'] },
];

/** 文件角色（第十八轮 §三）：只有 PLATFORM_SETTLEMENT 进入销售对账「平台账单」列，ERP_ORDER 进入「聚水潭」列 */
export function fileRoleFromType(fileType: string): string {
  const map: Record<string, string> = {
    jst_order: 'ERP_ORDER',
    pinduoduo: 'PLATFORM_SETTLEMENT',
    tmall: 'PLATFORM_SETTLEMENT',
    douyin: 'PLATFORM_SETTLEMENT',
    xiaohongshu: 'PLATFORM_SETTLEMENT',
    xiaohongshu_service: 'PLATFORM_SETTLEMENT',
    tmall_wechat: 'PLATFORM_SETTLEMENT',
    douyin_insurance: 'PLATFORM_SETTLEMENT',
    erp: 'WAREHOUSE_LOGISTICS',
    unknown: 'UNKNOWN',
  };
  return map[fileType] ?? 'UNKNOWN';
}

/** 根据表头识别文件类型（字段指纹） */
export function detectFileType(headers: string[]): FileTypeDetection {
  let best: FileTypeDetection = { fileType: 'unknown', platformCode: null, confidence: 0 };
  let bestScore = 0;
  for (const fp of FINGERPRINTS) {
    const score = fp.keywords.filter((k) => headers.some((h) => String(h).includes(k))).length;
    if (score > bestScore) {
      bestScore = score;
      best = { fileType: fp.fileType, platformCode: fp.platformCode, confidence: score / fp.keywords.length };
    }
  }
  if (bestScore < 2) return { fileType: 'unknown', platformCode: null, confidence: 0 };
  return best;
}

/** 拆分组合 SKU：xrz-01*2 → 基础SKU xrz-01，倍数 2 */
export function splitSku(raw: string): { baseSku: string; multiplier: number } {
  const v = String(raw || '').trim();
  const m = v.match(/^(.+?)\*(\d+)$/);
  if (m) return { baseSku: m[1].trim(), multiplier: parseInt(m[2], 10) };
  return { baseSku: v, multiplier: 1 };
}

/** 从备注/描述文本中提取长订单号（天猫订单号常藏在备注里） */
export function extractOrderNo(text: string): string | null {
  const m = String(text || '').match(/\d{15,}/);
  return m ? m[0] : null;
}

const get = (m: Record<string, any>, f: string) => (m[f] ? (Array.isArray(m[f]) ? m[f] : [m[f]]) : []);
const cell = (row: Record<string, any>, headers: string[]) =>
  headers.reduce((v, h) => (v === null || v === undefined || v === '' ? row[h] : v), null);

/** 把 ERP 明细解析为订单商品行 */
export function parseErpOrders(
  rows: Record<string, any>[],
  mapping: Record<string, any>,
  platformResolver: (name: string) => number | null,
  month: string,
): Array<Record<string, any>> {
  const platformH = get(mapping, 'platform').length ? get(mapping, 'platform') : ['平台'];
  const orderNoH = get(mapping, 'orderNo').length ? get(mapping, 'orderNo') : ['平台单号'];
  const skuH = get(mapping, 'product') || ['商品编码'];
  const nameH = ['商品名称'];
  const qtyH = ['复核数量', '数量'];
  const logisticsH = ['物流单号'];
  const weightH = ['快递重量', '重量'];
  const expressH = ['快递价格', '快递费'];
  const opH = ['操作费'];
  const timeH = get(mapping, 'date') || ['订单流入时间'];

  return rows.map((row) => {
    const rawSku = String(cell(row, skuH) ?? '').trim();
    const { baseSku, multiplier } = splitSku(rawSku);
    const lineQty = Math.round(toNumber(cell(row, qtyH)));
    const platformName = String(cell(row, platformH) ?? '').trim();
    const platformId = platformResolver(platformName);
    // 「其他」/无法识别平台 → 平台待确认（pending=1），不能静默丢弃
    const pending = !platformId && platformName ? 1 : 0;
    return {
      platformId,
      platformOrderNo: String(cell(row, orderNoH) ?? '').trim() || null,
      logisticsNo: String(cell(row, logisticsH) ?? '').trim() || null,
      orderTime: normalizeDateTime(cell(row, timeH)),
      shipMonth: month,
      rawSku: rawSku || null,
      baseSku: baseSku || null,
      bundleMultiplier: multiplier,
      productName: String(cell(row, nameH) ?? '').trim() || null,
      baseQuantity: lineQty * multiplier,
      expressWeight: toNumber(cell(row, weightH)),
      expressFee: toNumber(cell(row, expressH)),
      operationFee: toNumber(cell(row, opH)),
      pending,
    };
  }).filter((r) => r.platformId != null || r.pending === 1 || r.rawSku);
}

/** 把聚水潭订单商品明细（新格式）解析为订单商品行，并按平台自动拆分 */
export function parseJstOrderLines(
  rows: Record<string, any>[],
  platformResolver: (value: string) => number | null,
): Array<Record<string, any>> {
  const cell = (row: Record<string, any>, keys: string[]) => {
    for (const k of keys) {
      const v = row[k];
      if (v !== null && v !== undefined && String(v).trim() !== '') return v;
    }
    return null;
  };

  return rows
    .map((row) => {
      if (isSummaryRow(row)) return null;
      const site = String(cell(row, ['平台站点', '订单来源']) ?? '').trim();
      const source = String(cell(row, ['订单来源']) ?? '').trim();
      // 平台站点优先，其次订单来源
      const platformId = platformResolver(site) ?? platformResolver(source);

      const quantity = Math.round(toNumber(cell(row, ['数量'])));
      const unitPrice = toNumber(cell(row, ['商品单价']));
      const productAmount = toNumber(cell(row, ['商品金额']));
      const sellerReceived = toNumber(cell(row, ['卖家实收']));
      const buyerPaid = toNumber(cell(row, ['买家实付']));

      // 异常检测：单笔数量异常高，或商品金额远大于卖家实收（试用/赠送/字段异常）
      const anomaly =
        quantity >= 100 || (productAmount > 0 && sellerReceived < productAmount * 0.05) ? 1 : 0;

      const internalOrderNo = String(cell(row, ['内部订单号']) ?? '').trim() || null;
      const onlineOrderNo = String(cell(row, ['线上订单号', '原始线上订单号']) ?? '').trim() || null;
      const subOrderNo = String(cell(row, ['子订单编号', '线上子订单编号']) ?? '').trim() || null;
      // 款号列名随聚水潭版本变化：旧模板「sku编码」、新模板「商品编码」，历史「款号」三者都兼容
      const skuRaw = String(cell(row, ['款号', 'sku编码', '商品编码']) ?? '').trim() || null;
      return {
        platformId,
        internalOrderNo,
        onlineOrderNo,
        subOrderNo,
        originalOnlineOrderNo: String(cell(row, ['原始线上订单号']) ?? '').trim() || null,
        orderTime: normalizeDateTime(cell(row, ['下单时间'])),
        shipDate: normalizeDateTime(cell(row, ['发货日期'])),
        platformSite: site || null,
        orderSource: source || null,
        sku: skuRaw,
        productName: String(cell(row, ['商品名称']) ?? '').trim() || null,
        quantity,
        unitPrice,
        productAmount,
        isGift: String(cell(row, ['是否赠品']) ?? '').trim() || null,
        buyerPaid,
        sellerReceived,
        orderPaidAmount: toNumber(cell(row, ['已付金额'])),
        refundQuantity: Math.round(toNumber(cell(row, ['实退数量']))),
        orderRefundAmount: toNumber(cell(row, ['订单退款金额'])),
        orderStatus: String(cell(row, ['状态']) ?? '').trim() || null,
        subOrderStatus: String(cell(row, ['子订单状态']) ?? '').trim() || null,
        refundStatus: String(cell(row, ['退款状态']) ?? '').trim() || null,
        anomaly,
        uniqueKey: buildJstUniqueKey({ internalOrderNo, onlineOrderNo, subOrderNo, sku: skuRaw }),
      };
    })
    .filter((r) => r !== null && (r.platformId != null || r.sku)) as Array<Record<string, any>>;
}

/** 云仓账单汇总页（Sheet3）字段 → 解析结果字段 */
const CLOUD_SUMMARY_FIELDS: Array<{ label: string; key: string; integer?: boolean }> = [
  { label: '总单量', key: 'totalOrders', integer: true },
  { label: '快递费', key: 'expressFee' },
  { label: '单号费用', key: 'orderNoFee' },
  { label: '快递费应付', key: 'expressPayable' },
  { label: '操作费', key: 'operationFee' },
  { label: '拦截整理入库费用', key: 'interceptFee' },
  { label: '实际应付', key: 'actualPayable' },
];

/**
 * 从多 sheet 中提取云仓账单汇总（控制金额）。
 * 汇总页通常是「标签列 + 值列」结构（标签在一列、数值在相邻列），用 raw 二维数组扫描，
 * 避免 buildSheet 对无表头 sheet 的列名对象化把标签/值撞到一起。
 */
export function parseCloudBillSummary(sheets: Array<{ name: string; raw?: any[][] }>): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const sheet of sheets) {
    const aoa = sheet.raw || [];
    for (const row of aoa) {
      if (!row) continue;
      for (let i = 0; i < row.length; i++) {
        const label = String(row[i] ?? '').trim();
        const field = CLOUD_SUMMARY_FIELDS.find((f) => f.label === label);
        if (!field) continue;
        // 值取标签右侧第一个非空单元格
        let value: any = null;
        for (let j = i + 1; j < row.length; j++) {
          if (row[j] !== null && row[j] !== undefined && String(row[j]).trim() !== '') {
            value = row[j];
            break;
          }
        }
        if (value !== null) {
          const n = toNumber(value);
          out[field.key] = field.integer ? Math.round(n) : n;
        }
      }
    }
  }
  if (out.totalOrders === undefined && out.actualPayable === undefined) return null;
  // 单号费用单价 = 单号费用 ÷ 总单量（后续可能为空，兼容不同云仓模板）
  if (out.orderNoFee !== undefined && out.totalOrders) out.unitFee = out.orderNoFee / out.totalOrders;
  return out;
}

/** 把抖音「保费支出」保单子明细解析为行（只作追溯，不进利润） */
export function parseDouyinInsuranceLines(rows: Record<string, any>[]): Array<Record<string, any>> {
  return rows
    .map((row) => {
      const amount = toNumber(cell(row, ['金额(元)', '金额', '动账金额']));
      const flowNo = String(cell(row, ['动账流水号', '流水号']) ?? '').trim();
      const insuranceNo = String(cell(row, ['保险单号']) ?? '').trim();
      if (!insuranceNo && !flowNo) return null;
      return {
        insuranceNo: insuranceNo || null,
        flowNo: flowNo || null,
        subOrderNo: String(cell(row, ['关联子订单号', '子订单号']) ?? '').trim() || null,
        description: String(cell(row, ['摘要描述', '描述']) ?? '').trim() || null,
        occurTime: normalizeDateTime(cell(row, ['动账时间', '发生时间'])),
        amount,
      };
    })
    .filter((r) => r !== null && r.amount > 0) as Array<Record<string, any>>;
}

/** 抖音 39 列主账：全部按动账金额口径（每行净额），货款结算入账直接入收入，其余场景（寄件费/运费险/贴息/评价有礼等）按动账金额走资金口径 */
export function parseDouyinDetail(
  rows: Record<string, any>[],
  platformId: number,
  month: string,
): Array<Record<string, any>> {
  const flows: Array<Record<string, any>> = [];
  const push = (direction: 'income' | 'expense', stdAmount: number, rawType: string, categoryL1: string | null, categoryL2: string | null, orderNo: string | null, occurTime: string | null, remark: string | null, flowNo: string | null) => {
    if (!stdAmount) return;
    flows.push({
      platformId, month, direction, stdAmount, rawAmount: Math.abs(stdAmount), rawType, categoryL1, categoryL2,
      flowNo, orderNo, occurTime, description: null, remark,
    });
  };

  for (const row of rows) {
    if (isSummaryRow(row)) continue;
    const scene = String(cell(row, ['动账场景']) ?? '').trim();
    const directionRaw = String(cell(row, ['动账方向', '账户方向']) ?? '').trim();
    const isIncome = directionRaw === '入账' || directionRaw === 'income' || directionRaw === '收入';
    const amount = toNumber(cell(row, ['动账金额']));
    const signed = isIncome ? Math.abs(amount) : -Math.abs(amount);
    const orderNo = String(cell(row, ['订单号', '关联订单号']) ?? '').trim() || null;
    const occurTime = normalizeDateTime(cell(row, ['动账时间']));
    const remark = String(cell(row, ['备注']) ?? '').trim() || null;
    const flowNo = String(cell(row, ['动帐流水号', '动账流水号']) ?? '').trim() || null;

    if (scene === '货款结算入账') {
      // 动账金额口径：货款结算入账的「动账金额」已是净额（订单实付应结+补贴-平台服务费-佣金-站外推广费），
      // 直接按动账金额入收入，与商家总账（动账明细）一致，不再拆成经营总额（毛收入 + 单独佣金/推广费）。
      push('income', signed, '货款结算入账', 'revenue', '商品销售收入', orderNo, occurTime, remark, flowNo);
    } else if (scene === '退款-订单退款触发-退分账') {
      // 退分账返还：冲减平台服务费（正向）
      push('income', signed, '平台服务费返还', 'other', '平台服务费', orderNo, occurTime, remark, flowNo);
    } else if (scene === '退款-结算后退款-退用户') {
      push('expense', signed, '结算后退款', 'refund', '商品退款', orderNo, occurTime, remark, flowNo);
    } else if (scene === '在线寄件费') {
      push(isIncome ? 'income' : 'expense', signed, '在线寄件费', 'logistics', '平台寄件/快递服务费', orderNo, occurTime, remark, flowNo);
    } else if (scene === '退换货运费险') {
      push('expense', signed, '退换货运费险', 'other', '运费险', orderNo, occurTime, remark, flowNo);
    } else if (scene === '抖音月付联合贴息') {
      push('expense', signed, '抖音月付联合贴息', 'other', '月付贴息', orderNo, occurTime, remark, flowNo);
    } else {
      // 未识别场景：走资金口径，分类交给 classifier（category 先置空）
      push(isIncome ? 'income' : 'expense', signed, scene, null, null, orderNo, occurTime, remark, flowNo);
    }
  }
  return flows;
}

/** 小红书「订单结算」Sheet：按动账金额口径（结算入账的动账金额已是净额，已扣除平台佣金/买手佣金/手续费），
 *  结算入账→收入、退款→退款，与商家结算单「订单销售/订单退款」口径一致。 */
export function parseXiaohongshuSettlement(
  rows: Record<string, any>[],
  platformId: number,
  month: string,
): Array<Record<string, any>> {
  const flows: Array<Record<string, any>> = [];
  const push = (direction: 'income' | 'expense', stdAmount: number, rawType: string, categoryL1: string, categoryL2: string, orderNo: string | null, occurTime: string | null) => {
    if (!stdAmount) return;
    flows.push({
      platformId,
      month,
      direction,
      stdAmount,
      rawAmount: Math.abs(stdAmount),
      rawType,
      categoryL1,
      categoryL2,
      flowNo: null,
      orderNo,
      occurTime,
      description: null,
      remark: null,
    });
  };

  for (const row of rows) {
    if (isSummaryRow(row)) continue;
    const orderNo = String(cell(row, ['订单号', '结算单号']) ?? '').trim() || null;
    const occurTime = normalizeDateTime(cell(row, ['结算时间', '完成时间']));
    const txnType = String(cell(row, ['交易类型']) ?? '').trim();
    const amount = toNumber(cell(row, ['动账金额']));

    // 动账金额口径：结算入账→收入（净额），退款→退款（净额），其余按动账金额方向兜底
    if (txnType === '退款') {
      push('expense', amount, '退款', 'refund', '商品退款', orderNo, occurTime);
    } else if (amount > 0) {
      push('income', amount, '结算入账', 'revenue', '商品销售收入', orderNo, occurTime);
    } else if (amount < 0) {
      push('expense', amount, '结算入账', 'refund', '商品退款', orderNo, occurTime);
    }
  }
  return flows;
}

/** 小红书 Sheet3「其他服务款」：逐笔明细来源。
 *  运费宝 → 其他费用-运费宝；寄件服务 → 物流费用-平台寄件服务；新业务款项 → 待分类（categoryL1=null）。
 *  保留订单号/业务单号/结算时间/备注，支持金额下钻与追溯。 */
export function parseXiaohongshuServiceFees(
  rows: Record<string, any>[],
  platformId: number,
  month: string,
): Array<Record<string, any>> {
  const flows: Array<Record<string, any>> = [];
  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    if (isSummaryRow(row)) continue;
    const biz = String(cell(row, ['业务款项']) ?? '').trim();
    const orderNo = String(cell(row, ['订单号']) ?? '').trim() || null;
    const bizNo = String(cell(row, ['业务单号']) ?? '').trim() || null;
    const settleTime = normalizeDateTime(cell(row, ['结算时间']));
    const account = String(cell(row, ['结算账户']) ?? '').trim() || null;
    const amount = toNumber(cell(row, ['动账金额']));
    const commission = toNumber(cell(row, ['佣金金额']));
    const remark = String(cell(row, ['备注']) ?? '').trim() || null;
    if (!amount || !biz) continue;

    // 运费宝 → 其他经营费用；寄件服务 → 物流费用（平台寄件服务）；其余 → 待分类
    let categoryL1: string | null;
    let categoryL2: string | null;
    if (biz === '运费宝') { categoryL1 = 'other'; categoryL2 = '运费宝'; }
    else if (biz === '寄件服务') { categoryL1 = 'logistics'; categoryL2 = '平台寄件服务'; }
    else { categoryL1 = null; categoryL2 = null; }

    flows.push({
      platformId,
      month,
      direction: amount >= 0 ? 'income' : 'expense',
      stdAmount: amount,
      rawAmount: Math.abs(amount),
      rawType: biz,
      categoryL1,
      categoryL2,
      flowNo: bizNo,
      orderNo,
      occurTime: settleTime,
      description: account,
      remark: commission !== 0 ? `${remark ? remark + '；' : ''}佣金 ${commission}` : remark,
      sourceRowNo: idx + 1,
    });
  }
  return flows;
}

/** 小红书 Sheet1「总览」：当月账单控制总额，只用于核验，不作为逐笔明细来源。
 *  返回 { 项目名 → 金额 } 映射。 */
export function parseXiaohongshuOverview(rows: Record<string, any>[]): Map<string, number> {
  const map = new Map<string, number>();
  const nameH = rows.length ? Object.keys(rows[0]).find((h) => h.includes('项目')) : null;
  const amountH = rows.length ? Object.keys(rows[0]).find((h) => h.includes('金额')) : null;
  if (!nameH || !amountH) return map;
  for (const row of rows) {
    const name = String(row[nameH] ?? '').trim();
    if (!name) continue;
    const amount = toNumber(row[amountH]);
    if (amount === 0 && String(row[amountH] ?? '').trim() === '') continue;
    map.set(name, (map.get(name) ?? 0) + amount);
  }
  return map;
}

/** 天猫微信支付账单：交易收款→销售收款、退款→退款、扣款→按业务描述分平台费用/其他费用，未识别→待分类。
 *  主订单ID/子订单ID 保存为文本（防科学计数法），参与逐单桥接；支付流水号作唯一键。 */
export function parseWechatPayment(
  rows: Record<string, any>[],
  platformId: number,
  month: string,
): Array<Record<string, any>> {
  const flows: Array<Record<string, any>> = [];
  const push = (
    direction: 'income' | 'expense',
    stdAmount: number,
    rawType: string,
    categoryL1: string | null,
    categoryL2: string | null,
    orderNo: string | null,
    occurTime: string | null,
    remark: string | null,
    flowNo: string | null,
  ) => {
    if (!stdAmount) return;
    flows.push({
      platformId,
      month,
      direction,
      stdAmount,
      rawAmount: Math.abs(stdAmount),
      rawType,
      categoryL1,
      categoryL2,
      flowNo,
      orderNo,
      occurTime,
      description: null,
      remark,
    });
  };

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    if (isSummaryRow(row)) continue;
    const flowNo = String(cell(row, ['支付流水号']) ?? '').trim() || null;
    const mainOrderId = String(cell(row, ['主订单id', '主订单ID', '主订单号']) ?? '').trim() || null;
    const subOrderId = String(cell(row, ['子订单id', '子订单ID', '子订单号']) ?? '').trim() || null;
    const inType = String(cell(row, ['入帐类型', '入账类型']) ?? '').trim();
    const income = toNumber(cell(row, ['收入金额(元)', '收入金额']));
    const expense = toNumber(cell(row, ['支出金额(元)', '支出金额']));
    const bizDesc = String(cell(row, ['业务描述']) ?? '').trim();
    const remark = String(cell(row, ['备注']) ?? '').trim() || null;
    const occurTime = normalizeDateTime(cell(row, ['入账时间', '入帐时间']));

    // 订单ID 取主订单ID（子订单ID 作为补充）；存文本防科学计数法
    const orderNo = mainOrderId || null;
    if (!income && !expense) continue;

    if (inType === '交易收款' && income > 0) {
      push('income', income, '微信-交易收款', 'revenue', '商品销售收入', orderNo, occurTime, remark, flowNo);
    } else if (inType.includes('退款')) {
      push('expense', -expense, '微信-退款', 'refund', '商品退款', orderNo, occurTime, remark, flowNo);
    } else if (inType === '扣款') {
      const desc = `${bizDesc} ${remark ?? ''}`;
      if (desc.includes('公益')) {
        push('expense', -expense, '微信-公益宝贝捐赠', 'other', '公益捐赠', orderNo, occurTime, remark, flowNo);
      } else if (desc.includes('淘金币软件服务费')) {
        // 淘金币软件服务费统一归「其他经营费用」（与支付宝账单的交易分账淘金币一致，不再单独拉「淘金币服务费」一行）
        push('expense', -expense, '微信-淘金币软件服务费', 'other', '其他经营费用', orderNo, occurTime, remark, flowNo);
      } else if (desc.includes('软件服务费') || desc.includes('服务费')) {
        push('expense', -expense, '微信-平台服务费', 'other', '平台服务费', orderNo, occurTime, remark, flowNo);
      } else {
        // 未识别扣款 → 待分类（不得丢弃）
        push('expense', -expense, `微信-${bizDesc || '扣款'}`, null, null, orderNo, occurTime, remark, flowNo);
      }
    } else {
      // 其他入账类型 → 待分类
      push(income > 0 ? 'income' : 'expense', income > 0 ? income : -expense, `微信-${inType || '未知'}`, null, null, orderNo, occurTime, remark, flowNo);
    }
  }
  return flows;
}

/** 把平台资金明细解析为标准流水 */
export function parseStandardFlows(
  rows: Record<string, any>[],
  mapping: Record<string, any>,
  platformId: number,
  month: string,
): Array<Record<string, any>> {
  const incomeH = get(mapping, 'income');
  const expenseH = get(mapping, 'expense');
  const amountH = get(mapping, 'amount');
  const flowNoH = get(mapping, 'flowNo') || ['账务流水号', '动账流水号', '业务流水号'];
  const orderNoH = get(mapping, 'orderNo') || ['商户订单号', '关联订单号'];
  const categoryH = get(mapping, 'category');
  const detailH = get(mapping, 'detail');

  return rows
    .map((row) => {
      const cat = categoryH.length ? String(cell(row, categoryH) ?? '') : '';
      if (isSummaryRow(row)) return null; // 排除汇总行

      const income = incomeH.length ? toNumber(cell(row, incomeH)) : 0;
      const expense = expenseH.length ? toNumber(cell(row, expenseH)) : 0;
      const signed = amountH.length ? toNumber(cell(row, amountH)) : 0;

      let direction = 'expense';
      let stdAmount = 0;
      let rawAmount = 0;
      if (incomeH.length || expenseH.length) {
        // 收入/支出两列：列名已标注符号（收入金额（+元）、支出金额（-元）），
        // 即收入列为正、支出列为负，直接相加得到带符号净额。
        const net = income + expense;
        stdAmount = net;
        direction = net >= 0 ? 'income' : 'expense';
        rawAmount = Math.abs(net);
      } else if (amountH.length) {
        stdAmount = signed;
        direction = signed >= 0 ? 'income' : 'expense';
        rawAmount = Math.abs(signed);
      }

      const remark = detailH.length ? String(cell(row, detailH) ?? '') : '';
      const orderNo = orderNoH.length ? String(cell(row, orderNoH) ?? '').trim() : '';

      return {
        platformId,
        month,
        flowNo: flowNoH.length ? String(cell(row, flowNoH) ?? '').trim() || null : null,
        orderNo: orderNo || extractOrderNo(remark),
        direction,
        rawAmount,
        stdAmount,
        rawType: cat || null,
        description: String(cell(row, ['业务描述', '商品名称']) ?? '').trim() || null,
        remark: remark || null,
        occurTime: get(mapping, 'date').length ? normalizeDateTime(cell(row, get(mapping, 'date'))) : null,
      };
    })
    .filter((r) => r !== null && r.stdAmount !== 0) as Array<Record<string, any>>;
}

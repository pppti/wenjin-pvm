export interface FlowClassification {
  categoryL1: string | null; // 标准类目 rollup: revenue/refund/ad/logistics/other/withdrawal，null=待分类
  categoryL2: string | null; // 二级类目（用于「其他费用」等下钻），如 平台服务费/运费险/售后补偿
  isTransfer: boolean;
  inPnl: boolean;
  ruleVersion?: number | null; // 实际命中的映射规则版本（DB 规则命中时）
}

/** 数据库映射规则（category_mapping_rules 的有效行，按优先级升序） */
export interface CategoryRuleDef {
  platformId?: number | null;
  fileType?: string | null;
  rawType?: string | null;
  keywordPattern?: string | null;
  direction?: string | null;
  categoryCode: string;
  priority: number;
  version: number;
}

/** 标准类目字典项（standard_categories，按 code 索引） */
export interface CategoryDef {
  code: string;
  l1: string;
  l2: string;
  inProfit: number; // 0 = 资金划转，不进利润
  isTransfer: boolean;
}

/** 匹配数据库映射规则：命中则返回对应类目，未命中返回 null */
function matchDbRule(
  flow: { rawType?: string | null; description?: string | null; remark?: string | null; direction?: string | null; platformId?: number | null; fileType?: string | null },
  text: string,
  dbRules: CategoryRuleDef[],
  categoryMap: Map<string, CategoryDef>,
): FlowClassification | null {
  for (const r of dbRules) {
    if (r.platformId != null && r.platformId !== (flow.platformId ?? null)) continue;
    if (r.fileType != null && r.fileType !== (flow.fileType ?? null)) continue;
    if (r.direction != null && r.direction !== (flow.direction ?? null)) continue;
    if (r.rawType != null && !text.includes(r.rawType) && !(flow.rawType ?? '').includes(r.rawType)) continue;
    if (r.keywordPattern != null) {
      try {
        if (!new RegExp(r.keywordPattern).test(text)) continue;
      } catch {
        continue;
      }
    }
    const cat = categoryMap.get(r.categoryCode);
    if (!cat) continue;
    return {
      categoryL1: cat.l1,
      categoryL2: cat.l2,
      isTransfer: cat.isTransfer,
      inPnl: cat.inProfit === 1,
      ruleVersion: r.version,
    };
  }
  return null;
}

/** 内置规则：按优先级，命中的第一个生效 */
const BUILTIN_RULES: Array<{ cat: string; isTransfer: boolean; pattern: RegExp }> = [
  // 评价有礼/好评返现等营销工具支出：进入经营费用（其他费用），不是提现/资金划转
  { cat: 'other', isTransfer: false, pattern: /评价有礼|评价奖励|好评返现|好评奖励|评价红包|晒单奖励|货款充值评价有礼/ },
  // 真实资金划转：仅限明确提现/转账到公司账户等，不能把「转账」类型一律当提现（代扣款要按用途归经营费用）
  { cat: 'withdrawal', isTransfer: true, pattern: /提现|充值|调拨|冻结|解冻|余额|支付宝转账|转入公司账户|提现到银行卡/ },
  // 申诉补回（其他收入）优先于退款：如「极速退款，商家申诉成功」
  { cat: 'revenue', isTransfer: false, pattern: /申诉补回|申诉成功|补回/ },
  // 退款冲回/退款退分账（正向）冲减退款，不能进收入：如「退款-订单退款触发-退分账」
  { cat: 'refund', isTransfer: false, pattern: /退款.*退分账|退款冲回|退款后退分账/ },
  // 分账返还/平台服务费返还（费用退回）：如「退分账」（不含退款前缀）
  { cat: 'revenue', isTransfer: false, pattern: /分账返还|平台服务费返还|退分账/ },
  // 售后补偿/延迟发货/虚假发货/运费补偿等罚款：属于「其他费用」，不能混入「商品退款」
  { cat: 'other', isTransfer: false, pattern: /售后费用|售后补偿|延迟发货|虚假发货|运费补偿|赔付|小额打款/ },
  { cat: 'refund', isTransfer: false, pattern: /退款|售后|仅退款/ },
  // 达人佣金/淘宝客是 CPS 佣金（按成交付费），归「其他费用-佣金」，不是投流（投流只指直通车/万相台/千川等按曝光/点击付费）
  { cat: 'ad', isTransfer: false, pattern: /投流|广告|推广|直通车|万相台|引力魔方|千川|消耗/ },
  { cat: 'logistics', isTransfer: false, pattern: /物流|快递|运费|仓储|配送|操作费|寄件/ },
  // 费用返还/退回优先于「其他费用」，避免"服务费返还"被归到其他
  { cat: 'revenue', isTransfer: false, pattern: /服务费返还|返还|退回|返款/ },
  { cat: 'other', isTransfer: false, pattern: /佣金|技术服务费|技术费|手续费|分账|收费|罚款|服务费|淘金币|公益|贴息|体验提升|月付|代扣返点|返点|积分/ },
  { cat: 'revenue', isTransfer: false, pattern: /交易收入|货款|入账|销售收入|成交收入|优惠券结算|补贴|收入/ },
];

/**
 * 二级类目细分：在 L1 已确定的基础上，按原始账务类型/描述/备注识别更细的子类。
 * 只用于展示下钻，不参与利润汇总。
 */
const SUB_RULES: Array<{ l1: string; l2: string; pattern: RegExp }> = [
  // 收入细分
  { l1: 'revenue', l2: '申诉补回', pattern: /申诉补回|申诉成功|补回/ },
  { l1: 'revenue', l2: '分账返还', pattern: /退分账|分账返还/ },
  { l1: 'revenue', l2: '平台补贴/优惠券收入', pattern: /优惠券结算|补贴|返点|返现|奖励/ },
  { l1: 'revenue', l2: '平台费用返还', pattern: /服务费返还|返还|退回|返款/ },
  // 退款细分
  { l1: 'refund', l2: '退款冲回', pattern: /退分账|冲回|退款冲回/ },
  { l1: 'refund', l2: '优惠券退款扣回', pattern: /优惠券退款|优惠券扣回|券退款/ },
  // 物流细分
  { l1: 'logistics', l2: '平台充值/起件费', pattern: /起件|充值/ },
  { l1: 'logistics', l2: '平台寄件/快递服务费', pattern: /寄件|快递/ },
  { l1: 'logistics', l2: '快递费', pattern: /运费/ },
  { l1: 'logistics', l2: '操作费', pattern: /操作费/ },
  { l1: 'logistics', l2: '仓储费', pattern: /仓储|仓租/ },
  { l1: 'logistics', l2: '退货运费/补偿', pattern: /退货运费|运费补偿/ },
  // 其他费用细分（对应「其他费用」黑箱展开）
  { l1: 'other', l2: '平台服务费/技术服务费', pattern: /技术服务费|软件服务费|平台服务费|基础技术服务/ },
  { l1: 'other', l2: '佣金/达人推广', pattern: /佣金|达人|淘宝客|联盟/ },
  { l1: 'other', l2: '积分返点/平台权益费', pattern: /返点|积分/ },
  { l1: 'other', l2: '运费险', pattern: /运费险|保费/ },
  { l1: 'other', l2: '月付贴息', pattern: /月付|贴息/ },
  { l1: 'other', l2: '消费者体验提升计划', pattern: /消费者体验|体验提升/ },
  { l1: 'other', l2: '售后补偿', pattern: /售后补偿|补偿|赔付/ },
  { l1: 'other', l2: '延迟/虚假发货扣款', pattern: /延迟发货|虚假发货|超时发货/ },
  { l1: 'other', l2: '小额打款', pattern: /小额打款|打款/ },
  { l1: 'other', l2: '公益捐赠', pattern: /公益|捐赠/ },
  { l1: 'other', l2: '罚款', pattern: /罚款|违约金/ },
  { l1: 'other', l2: '淘金币服务费', pattern: /淘金币/ },
  { l1: 'other', l2: '内容推广费', pattern: /内容推广|内容服务/ },
  { l1: 'other', l2: '支付手续费', pattern: /支付手续费|手续费|花呗/ },
  { l1: 'other', l2: '营销工具费用/评价有礼', pattern: /评价有礼|评价奖励|好评返现|好评奖励|评价红包|晒单奖励/ },
  { l1: 'other', l2: '待确认费用', pattern: /./ },
  // 划转细分（充值流入与提现流出分开，均不参与经营统计）
  { l1: 'withdrawal', l2: '资金划转—充值', pattern: /充值|大额充值|余额充值|账户充值|资金转入/ },
  { l1: 'withdrawal', l2: '资金划转—提现', pattern: /提现|转入公司账户|提现到银行卡/ },
  { l1: 'withdrawal', l2: '内部转账', pattern: /转账|调拨|冻结|解冻|余额/ },
];

/** 按 L1 找对应的二级类目 */
export function classifySubcategory(l1: string | null, text: string): string | null {
  if (!l1) return null;
  const t = String(text || '');
  for (const r of SUB_RULES) {
    if (r.l1 === l1 && r.pattern.test(t)) return r.l2;
  }
  // 兜底默认二级类目
  if (l1 === 'revenue') return '商品销售收入';
  if (l1 === 'refund') return '商品退款';
  if (l1 === 'ad') return '广告消耗';
  if (l1 === 'logistics') return '物流及操作费';
  if (l1 === 'other') return '待确认费用';
  if (l1 === 'withdrawal') return '资金划转';
  return null;
}

/**
 * 把一条标准化流水归类到标准类目。
 * 优先级：自定义规则 > 内置规则 > 收入方向默认归收入 > 未命中支出归「待分类」。
 */
export function classifyFlow(
  flow: { rawType?: string | null; description?: string | null; remark?: string | null; direction?: string | null; platformId?: number | null; fileType?: string | null },
  customRules?: Map<string, string>,
  dbRules?: CategoryRuleDef[],
  categoryMap?: Map<string, CategoryDef>,
): FlowClassification {
  const text = [flow.rawType, flow.description, flow.remark].filter(Boolean).join(' ');

  // 营销工具支出（评价有礼/好评返现等）是硬规则：优先于任何 DB 映射规则，
  // 避免被「提现|充值」等宽泛规则误判为资金划转（如「货款充值评价有礼保证金」含「充值」字样）
  if (/评价有礼|评价奖励|好评返现|好评奖励|评价红包|晒单奖励|货款充值评价有礼/.test(text)) {
    return { categoryL1: 'other', categoryL2: '营销工具费用/评价有礼', isTransfer: false, inPnl: true };
  }

  // 账务类型为「退款」是硬规则：优先于描述类规则。
  // 拼多多「退运费/运费判责」账务类型是「退款」、业务描述却是「售后费用-运费补偿」，
  // 若走描述匹配会被「售后补偿/运费补偿」规则误判为售后费用，导致退款漏计、净销售虚高。
  if (flow.rawType === '退款') {
    return { categoryL1: 'refund', categoryL2: '商品退款', isTransfer: false, inPnl: true };
  }

  // 数据库映射规则优先（标准类目字典 + 规则表，含优先级/生效日期/版本）
  if (dbRules && dbRules.length && categoryMap) {
    const hit = matchDbRule(flow, text, dbRules, categoryMap);
    if (hit) return hit;
  }

  // 自定义规则优先（用户自己填写的关键词）
  if (customRules) {
    for (const [kw, cat] of customRules.entries()) {
      if (kw && text.includes(kw)) {
        const isTransfer = cat === 'withdrawal';
        return { categoryL1: cat, categoryL2: classifySubcategory(cat, text), isTransfer, inPnl: !isTransfer };
      }
    }
  }

  // 方向敏感的费用退回：正向的「在线寄件费」冲减物流费（寄件费返还），不能进收入；
  // 正向的「转账代扣款」才是费用退回（其他收入）
  if (flow.direction === 'income') {
    if (/在线寄件费/.test(text)) {
      return { categoryL1: 'logistics', categoryL2: '平台寄件/快递服务费', isTransfer: false, inPnl: true };
    }
    if (flow.rawType === '转账' && /代扣/.test(text)) {
      return { categoryL1: 'revenue', categoryL2: '费用退回', isTransfer: false, inPnl: true };
    }
  }

  // 内置规则
  for (const r of BUILTIN_RULES) {
    if (r.pattern.test(text)) {
      return { categoryL1: r.cat, categoryL2: classifySubcategory(r.cat, text), isTransfer: r.isTransfer, inPnl: !r.isTransfer };
    }
  }

  // 收入方向未命中 → 归入收入
  if (flow.direction === 'income') {
    return { categoryL1: 'revenue', categoryL2: '商品销售收入', isTransfer: false, inPnl: true };
  }

  // 支出未命中 → 待分类
  return { categoryL1: null, categoryL2: null, isTransfer: false, inPnl: true };
}

// 第二十一轮自动化测试：单品投流联动、跨期订单桥接、拼多多物流显示。
// 运行：node test-round21.mjs
const BASE = 'http://localhost:3000/api';
let TOKEN = '';

async function api(method, path, data) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
    body: data != null ? JSON.stringify(data) : undefined,
  });
  const json = await res.json();
  if (res.status >= 400) throw new Error(`${path} -> ${res.status} ${json.message || ''}`);
  return json.data;
}

const results = [];
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  results.push({ name, ok, actual, expected });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  实际=${JSON.stringify(actual)} 期望=${JSON.stringify(expected)}`}`);
}
const near = (a, b, eps = 0.01) => Math.abs(a - b) < eps;

async function main() {
  TOKEN = (await api('POST', '/auth/login', { username: 'admin', password: 'admin123' })).accessToken;

  // ===== §6.1 单品投流 =====
  // 注：第二十四轮已作废「8 月莲花乳液无投流」结论，莲花乳液既有销售又有投流 1039.05（HAS_AD）
  const matrix = await api('GET', '/summary/product-ad-status?month=2026-08');
  const lhry = matrix.products.find((p) => p.platformId === 1 && p.productId === 8);
  check('莲花乳液(拼多多) 投流状态 has_ad', lhry && lhry.adStatus, 'has_ad');
  check('莲花乳液(拼多多) 投流金额 1039.05', lhry && near(lhry.adAmount, 1039.05), true);

  // 2. 净颜清露精华液（产品 4）确认无投流后，产品分析不再显示待确认
  const jy = matrix.products.find((p) => p.platformId === 1 && p.productId === 4);
  check('净颜清露(拼多多) 投流状态 no_ad', jy && jy.adStatus, 'no_ad');
  const pp = await api('GET', '/summary/products?month=2026-08');
  const jyProfit = pp.find((r) => r.platformId === 1 && r.productId === 4);
  check('净颜清露 产品分析状态 none', jyProfit && jyProfit.adStatus, 'none');

  // 3. 同一产品不再同时拥有有效「有投流」和「无投流」
  const bad = matrix.products.filter((p) => p.adStatus === 'has_ad' && p.noAd);
  check('无同时存在 有投流+无投流 的产品', bad.length, 0);

  // ===== §6.2 跨期订单桥接 =====
  const aug = await api('GET', '/summary/reconciliation-bridge/1?month=2026-08');
  check('8月 内部订单 605 / 外部订单 606', [aug.erpInternalCount, aug.erpExternalCount], [605, 606]);
  check('8月 未结算内部 218 / 外部 219', [aug.erpUnsettledCount, aug.erpUnsettledExternalCount], [218, 219]);
  check('8月 合并展开差异 +1', aug.mergedExpandDiff, 1);
  check('8月 重复订单号剔除 1', aug.dedupRemovedCount, 1);
  check('8月 下月已结算 219 / 无法匹配 0', [aug.crossSettledCount, aug.crossUnmatchedCount], [219, 0]);
  const sep = await api('GET', '/summary/reconciliation-bridge/1?month=2026-09');
  check('9月 以前月份结算 219（不再 220）', sep.billPreviousCount, 219);

  // ===== §6.3 拼多多物流费 =====
  const pdd = (await api('GET', '/summary/platform/1?month=2026-08')).current;
  check('拼多多 平台账单物流扣费 0', near(pdd.platformBillLogistics, 0), true);
  check('拼多多 手工充值/起件费 1000', near(pdd.manualRechargeFee, 1000), true);
  check('拼多多 云仓 853 + 291.30 + 9.19', near(pdd.cloudExpressFee + pdd.cloudOperationFee + pdd.cloudInterceptFee, 1153.49), true);
  check('拼多多 物流合计 2153.49', near(pdd.logisticsCost, 2153.49), true);
  check('拼多多 组成明细之和 = 合计', near(pdd.platformBillLogistics + pdd.manualRechargeFee + pdd.manualAdjustLogistics + pdd.cloudExpressFee + pdd.cloudOperationFee + pdd.cloudInterceptFee, pdd.logisticsCost), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(1); });

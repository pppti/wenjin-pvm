// 第二十四轮自动化测试：莲花乳液映射修正、跨期金额差异逐单明细、投流状态权威。
// 运行：node test-round24.mjs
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

  // ===== 莲花乳液映射回归 =====
  const pp = await api('GET', '/summary/products?month=2026-08');
  const pdd = pp.filter((r) => r.platformId === 1);
  const lhry = pdd.filter((r) => r.productId === 8);
  const qty = lhry.reduce((a, r) => a + r.quantity, 0);
  const orders = lhry.reduce((a, r) => a + r.orderCount, 0);
  const refund = lhry.reduce((a, r) => a + (r.refund ?? 0), 0);
  check('莲花乳液 37 单', orders, 37);
  check('莲花乳液 39 件', qty, 39);
  check('莲花乳液 退款 467.44', near(refund, 467.44), true);
  check('莲花乳液 投流 1039.05 已确认投流', near(lhry[0]?.adCost ?? 0, 1039.05) && lhry[0]?.adStatus === 'direct', true);
  const xrz = pdd.filter((r) => r.productId === 5);
  const xrzBase = xrz.reduce((a, r) => a + (r.baseQuantity ?? 0), 0);
  check('仙人掌面膜 基础单位销量 938', xrzBase, 938);

  // ===== 跨期金额差异逐单明细 =====
  const bridge = await api('GET', '/summary/reconciliation-bridge/1?month=2026-08');
  check('8月 跨期金额差异 35.30', near(bridge.crossAmountDiff, 35.30), true);
  const diff = await api('GET', '/summary/reconciliation-diff/1?month=2026-08');
  check('逐单差异合计 = 35.30', near(diff.totalDiff, 35.30), true);
  check('逐单差异合计与桥接一致', near(diff.totalDiff, bridge.crossAmountDiff), true);
  check('差异订单数 = 1', diff.totalCount, 1);
  check('差异订单 260822-155052992852660', diff.items[0]?.externalOrderNo, '260822-155052992852660');

  // 平台总销售/退款不变（映射只改变产品归属，不改变平台账单口径）
  const pddDetail = (await api('GET', '/summary/platform/1?month=2026-08')).current;
  check('拼多多8月 净销售额不变 35255.73', near(pddDetail.netRevenue, 35255.73), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(1); });

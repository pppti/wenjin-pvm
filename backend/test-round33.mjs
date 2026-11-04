// 第三十三轮收尾自动化测试：核验文档 9 项最低验收标准。
// 运行：node test-round33.mjs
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
  results.push({ name, ok });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  实际=${JSON.stringify(actual)} 期望=${JSON.stringify(expected)}`}`);
}
const near = (a, b, eps = 0.01) => Math.abs(a - b) < eps;

async function main() {
  TOKEN = (await api('POST', '/auth/login', { username: 'admin', password: 'admin123' })).accessToken;

  // 验收1：9月对账主表恢复数据（4 平台已确认）
  const recs9 = await api('GET', '/summary/reconciliations?month=2026-09');
  check('9月对账 4 平台', recs9.length, 4);
  check('9月对账 全部 confirmed', recs9.every((p) => p.status === 'confirmed'), true);

  // 验收2：8月天猫微信桥接闭环（5笔429.62 已匹配）
  const bridge = await api('GET', '/summary/reconciliation-bridge/2?month=2026-08');
  check('8月天猫 无法匹配=0', bridge.crossUnmatchedCount, 0);
  check('8月天猫 跨期差额=0', bridge.crossAmountDiff, 0);

  // 验收5：较上周期返回 prevSource + 上周期日期
  const report = await api('GET', '/short-cycle/report?start=2026-09-28&end=2026-10-04');
  check('上周期 = 2026-09-21~09-27', [report.prevPeriodStart, report.prevPeriodEnd], ['2026-09-21', '2026-09-27']);
  check('产品环比含 prevSource', report.products.every((p) => 'prevSource' in p), true);

  // 验收6：抖音短周期 0 金额异常已提示
  check('抖音 0金额异常已提示', report.anomalies.some((a) => a.type === 'orders_no_amount'), true);

  // 验收7：短周期订单明细可查
  const orders = await api('GET', '/short-cycle/orders?start=2026-09-28&end=2026-10-04');
  check('短周期订单明细 >0', orders.length > 0, true);

  // 验收8：单品投流待映射清零（无 productId=null 的销售产品）
  const adStatus = await api('GET', '/summary/product-ad-status?month=2026-09');
  check('单品投流 无未映射销售产品', !adStatus.products.some((p) => p.productId == null && p.quantity > 0), true);
  check('单品投流 作废记录单独列表', Array.isArray(adStatus.voided), true);

  // 工资分摊核平：平台分摊合计 = 有效工资合计 18522.62
  const salary = await api('GET', '/salary/summary?month=2026-09');
  const platSum = salary.byPlatform.reduce((s, p) => s + p.amount, 0);
  const empSum = salary.byEmployee.reduce((s, e) => s + e.total, 0);
  check('工资分摊合计=有效工资合计', near(platSum, empSum), true);
  check('工资分摊合计=18522.62', near(platSum, 18522.62), true);

  // 验收9：10月无正式账成本归零
  const ov10 = await api('GET', '/summary/overview?month=2026-10');
  check('10月净销=0 净利=0', [ov10.totalNetRevenue, ov10.totalNetProfit], [0, 0]);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(2); });

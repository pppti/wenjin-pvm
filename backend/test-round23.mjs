// 第二十三轮自动化测试：跨期金额核验、评价有礼分类、汇总核验计算状态、批次作废。
// 运行：node test-round23.mjs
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

  // ===== 测试 1：跨期桥接金额核验 =====
  const aug = await api('GET', '/summary/reconciliation-bridge/1?month=2026-08');
  check('8月 订单匹配 219/219', [aug.crossSettledCount, aug.crossUnsettledCount, aug.crossUnmatchedCount], [219, 0, 0]);
  check('8月 跨期 ERP 实收 8377.26', near(aug.erpUnsettled, 8377.26), true);
  check('8月 下月结算金额 8341.96', near(aug.crossSettledAmount, 8341.96), true);
  check('8月 金额差异 35.30', near(aug.crossAmountDiff, 35.30), true);

  // ===== 测试 2：评价有礼分类 =====
  const pdd = (await api('GET', '/summary/platform/1?month=2026-09')).current;
  check('拼多多9月 提现流出 60500', near(pdd.withdrawal, 60500), true);
  check('拼多多9月 其他费用 895.78', near(pdd.otherCost, 895.78), true);
  check('拼多多9月 经营利润 27159.85', near(pdd.netProfit, 27159.85), true);
  const dy = (await api('GET', '/summary/platform/3?month=2026-09')).current;
  check('抖音9月 提现流出 0', near(dy.withdrawal, 0), true);
  check('抖音9月 其他费用 34.14', near(dy.otherCost, 34.14), true);
  check('抖音9月 经营利润 1378.55', near(dy.netProfit, 1378.55), true);

  // ===== 测试 3：汇总核验计算状态 =====
  const uploads = await api('GET', '/uploads?pageSize=100');
  const list = uploads.list ?? uploads.data ?? [];
  const b79 = list.find((r) => r.id === 79);
  const b80 = list.find((r) => r.id === 80);
  const b78 = list.find((r) => r.id === 78);
  check('批次79(天猫汇总) computeStatus=verification', b79?.computeStatus, 'verification');
  check('批次80(天猫明细) computeStatus=formal', b80?.computeStatus, 'formal');
  check('批次78(抖音明细) computeStatus=formal', b78?.computeStatus, 'formal');

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(1); });

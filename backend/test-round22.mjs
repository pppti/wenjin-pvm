// 第二十二轮自动化测试：拼多多逐单桥接文案、抖音账单去重、天猫充值过滤。
// 运行：node test-round22.mjs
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

  // ===== 测试 1/2：拼多多逐单桥接 =====
  const aug = await api('GET', '/summary/reconciliation-bridge/1?month=2026-08');
  check('8月 内部 605 / 外部 606', [aug.erpInternalCount, aug.erpExternalCount], [605, 606]);
  check('8月 跨期内部 218 / 外部 219', [aug.erpUnsettledCount, aug.erpUnsettledExternalCount], [218, 219]);
  check('8月 下月匹配 219 / 仍未结算 0 / 无法匹配 0', [aug.crossSettledCount, aug.crossUnsettledCount, aug.crossUnmatchedCount], [219, 0, 0]);
  const sep = await api('GET', '/summary/reconciliation-bridge/1?month=2026-09');
  check('9月 内部 1003 / 外部 986', [sep.erpInternalCount, sep.erpExternalCount], [1003, 986]);
  check('9月 内外净差 -17', sep.externalInternalDiff, -17);
  check('9月 重复剔除 19', sep.dedupRemovedCount, 19);
  check('9月 尚未上传10月账单 → 待核验 258 / 无法匹配 0', [sep.crossPendingCount, sep.crossUnmatchedCount], [258, 0]);
  check('9月 下月账单存在标记 false', sep.nextMonthBillExists, false);

  // ===== 测试 3：抖音 9 月汇总/明细去重 =====
  const dy = (await api('GET', '/summary/platform/3?month=2026-09')).current;
  check('抖音9月 销售收入 2423.27（非双倍 4846.54）', near(dy.revenue, 2423.27), true);
  check('抖音9月 物流 38.51', near(dy.flowLogistics, 38.51), true);
  // 注：评价有礼 30 元已按第二十三轮归入其他费用，故其他费用=4.14+30=34.14、提现流出=0
  check('抖音9月 其他费用 34.14', near(dy.otherCost, 34.14), true);
  check('抖音9月 提现流出 0（评价有礼已移出，且无重复）', near(dy.withdrawal, 0), true);
  const dyFlows = await api('GET', '/uploads/flows?platformId=3&month=2026-09');
  const dyInPnl = dyFlows.filter((f) => f.sourceFileRole !== '汇总核验');
  check('抖音9月 流水 78 笔（排除汇总核验批次后）', dyInPnl.length, 78);

  // ===== 测试 4：天猫 9 月充值过滤 =====
  const tm = (await api('GET', '/summary/platform/2?month=2026-09')).current;
  check('天猫9月 销售收入不含 50000 充值', near(tm.revenue, 2240.53), true);
  check('天猫9月 提现流出 1000（不含 50000 充值）', near(tm.withdrawal, 1000), true);
  check('天猫9月 充值流入 50000（单独监控，不计提现）', near(tm.rechargeInflow, 50000), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(1); });

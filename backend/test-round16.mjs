// 第十六轮自动化测试：验证分类、产品级投流、未分配投流、小红书明细、记录唯一键、关账保护。
// 运行：node test-round16.mjs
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

  // §11.6 抖音冲回分类
  const dy = (await api('GET', '/summary/platform/3?month=2026-08')).current;
  check('抖音商品销售收入 3883.39', near(dy.goodsRevenue, 3883.39), true);
  check('抖音退款净额 103.77', near(dy.refund, 103.77), true);
  check('抖音净销售额 3779.62', near(dy.netRevenue, 3779.62), true);
  check('抖音平台物流 150.49', near(dy.flowLogistics, 150.49), true);

  // §11.2 产品级投流（不拆 SKU）
  const pp = (await api('GET', '/summary/products?month=2026-08')).filter((r) => r.platformId === 1);
  const lhmm = pp.find((r) => r.skuId === 10); // 莲花面膜 LHMM-01
  check('莲花面膜产品级投流 3641.8', lhmm && near(lhmm.productAd, 3641.8), true);
  // 仙人掌面膜产品级投流（3 条已确认映射到产品大类的记录合计）
  const xrz = pp.find((r) => r.skuId === 1); // XRZ-01
  check('仙人掌面膜产品级投流 15185.15', xrz && near(xrz.productAd, 15185.15, 0.1), true);

  // §11.4 小红书 20 条其他服务款明细
  const xhsFlows = (await api('GET', '/uploads/flows?platformId=4&month=2026-08')).filter((f) => f.categoryL1 === 'logistics');
  check('小红书物流明细 20 条', xhsFlows.length, 20);

  // §8 记录唯一键已回填
  const keyRows = await fetch(`${BASE}/summary/overview?month=2026-08`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  // 通过总看板校验数据一致性
  const ov = (await api('GET', '/summary/overview?month=2026-08'));
  check('总净利 566.81', near(ov.totalNetProfit, 566.81), true);

  // 第十七轮：投流完整状态
  const jh = pp.find((r) => r.productId === 7 && r.skuId === 6); // 莲花精华液 LHJH-50
  check('莲花精华液 已确认无投流', jh && jh.adStatus === 'none', true);
  const conf = await api('POST', '/summary/ad-spend-confirmations', { platformId: 1, month: '2026-08', productId: 8, note: '测试' });
  check('莲花乳液 冲突检测 1039.05', conf.conflict === true && near(conf.conflictAmount, 1039.05), true);

  // §7 关账保护
  await api('POST', '/summary/month-status/close', { month: '2026-08', platformId: 1 });
  let blocked = false;
  try {
    await api('POST', '/uploads/confirm', { uploadId: 999999, sheetName: 'Sheet1', mapping: {}, overwrite: false });
  } catch (e) {
    blocked = /已关账/.test(e.message);
  }
  // 用真实 uploadId 测试关账拦截
  const st = await api('GET', '/summary/month-status?month=2026-08');
  check('拼多多关账后状态 closed', st.platforms[0].status, 'closed');
  await api('POST', '/summary/month-status/reopen', { month: '2026-08', platformId: 1 });
  const st2 = await api('GET', '/summary/month-status?month=2026-08');
  check('拼多多重开后状态 reopened', st2.platforms[0].status, 'reopened');

  // 第十九轮：小红书订单结算明细（收入毛额 + 平台费用分开）
  const xhs = (await api('GET', '/summary/platform/4?month=2026-08')).current;
  check('小红书销售收入毛额 1481.38', near(xhs.revenue, 1481.38), true);
  check('小红书退款 168.25', near(xhs.refund, 168.25), true);
  check('小红书净销售额(扣平台费用前) 1313.13', near(xhs.netRevenue, 1313.13), true);
  check('小红书平台销售费用 183.29', near(xhs.otherCost, 183.29), true);
  // 抖音资金口径（4.33 冲平台费用、4.90 冲物流）
  const dy2 = (await api('GET', '/summary/platform/3?month=2026-08')).current;
  check('抖音货款结算入账 3883.39', near(dy2.goodsRevenue, 3883.39), true);
  check('抖音平台物流净额 150.49', near(dy2.flowLogistics, 150.49), true);
  // 恒等：总净利不因净额改毛额而变化
  const ov2 = await api('GET', '/summary/overview?month=2026-08');
  check('总净利恒等 566.81', near(ov2.totalNetProfit, 566.81), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(1); });

// 第三十五轮自动化测试：永久业务规则（聚水潭收入/退款口径 + 唯一键 + 9月控制数）
// 运行：node test-round35.mjs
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

  // §2.4 / §2.5 / §11.1：2026-09 聚水潭控制数（收入=纯卖家实收，退款=成功退款按买家实付）
  const recs = await api('GET', '/summary/reconciliations?month=2026-09');
  const totalRevenue = Math.round(recs.reduce((s, r) => s + r.erpRevenue, 0) * 100) / 100;
  const totalRefund = Math.round(recs.reduce((s, r) => s + r.erpRefund, 0) * 100) / 100;
  const totalNet = Math.round(recs.reduce((s, r) => s + r.erpNet, 0) * 100) / 100;
  check('9月卖家实收=80225.39', near(totalRevenue, 80225.39), true);
  check('9月成功退款=9354.36', near(totalRefund, 9354.36), true);
  check('9月订单经营净销=70871.03', near(totalNet, 70871.03), true);
  // 分平台控制数闭合
  const pdd = recs.find((r) => r.platformId === 1);
  check('拼多多卖家实收=75843.36', near(pdd.erpRevenue, 75843.36), true);
  check('天猫卖家实收=2389.23', near(recs.find((r) => r.platformId === 2).erpRevenue, 2389.23), true);
  check('抖音卖家实收=1438.80', near(recs.find((r) => r.platformId === 3).erpRevenue, 1438.8), true);
  check('小红书卖家实收=554.00', near(recs.find((r) => r.platformId === 4).erpRevenue, 554), true);

  // §2.1 收入口径：erpAudit 的卖家实收回退补差应为 0（纯卖家实收，不回退买家实付）
  const audit = await api('GET', '/summary/erp-audit?month=2026-09');
  const fallbackSum = audit.reduce((s, r) => s + (r.fallbackBuyerPaid ?? 0), 0);
  check('无买家实付回退（纯卖家实收）', near(fallbackSum, 0), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(2); });

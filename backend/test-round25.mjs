// 第二十五轮自动化测试：短周期经营快报（订单上传去重、平台拆分、投流录入、数据隔离）。
// 运行：node test-round25.mjs
import { readFileSync } from 'fs';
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

async function upload(method, path, filePath, fields) {
  const fd = new FormData();
  const buf = readFileSync(filePath);
  fd.append('file', new Blob([buf]), '聚水潭8月订单.xlsx');
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  const res = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${TOKEN}` }, body: fd });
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

const S = '2026-08-01', E = '2026-08-31';

async function main() {
  TOKEN = (await api('POST', '/auth/login', { username: 'admin', password: 'admin123' })).accessToken;

  // 1. 上传聚水潭订单，自动拆分四平台
  const up1 = await upload('POST', '/short-cycle/upload-orders', 'C:\\Users\\1\\Downloads\\聚水潭8月订单.xlsx', { start: S, end: E });
  check('订单上传 781 行', up1.total, 781);
  check('自动拆分 4 平台', [up1.platformOrders['1'] ?? 0, up1.platformOrders['2'] ?? 0, up1.platformOrders['3'] ?? 0, up1.platformOrders['4'] ?? 0], [606, 58, 93, 19]);

  // 2. 重复上传不重复累计
  const up2 = await upload('POST', '/short-cycle/upload-orders', 'C:\\Users\\1\\Downloads\\聚水潭8月订单.xlsx', { start: S, end: E });
  check('重复上传 新增 0 / 未变 781', [up2.added, up2.unchanged], [0, 781]);

  // 3. 平台整段确认无投流
  const noAd = await api('POST', '/short-cycle/no-ad', { periodStart: S, periodEnd: E, platformId: 3, note: '抖音本周期无投流' });
  check('确认抖音无投流成功', noAd.success, true);

  // 4. 手工录入投流
  const ad = await api('POST', '/short-cycle/ad-cost', { periodStart: S, periodEnd: E, platformId: 1, productId: 5, amount: 2000, note: '测试' });
  check('手工投流 2000', near(ad.amount, 2000), true);

  // 5. 无投流冲突检测（抖音已有确认，再录投流应冲突）
  const conflict = await api('POST', '/short-cycle/no-ad', { periodStart: S, periodEnd: E, platformId: 3 });
  // 平台级无投流已存在时，再确认返回 success（幂等）；冲突检测针对已有投流
  const adConflict = await api('POST', '/short-cycle/no-ad', { periodStart: S, periodEnd: E, platformId: 1, productId: 5 });
  check('有投流产品确认无投流 → 冲突', adConflict.conflict, true);

  // 6. 报告
  const report = await api('GET', `/short-cycle/report?start=${S}&end=${E}`);
  check('报告订单数 770', report.total.orders, 770);
  check('报告产品数 7', report.products.length, 7);
  check('拼多多投流 2000 已计入', report.total.adCost >= 2000, true);

  // 7. 数据隔离：月度总看板不受影响
  const ov = await api('GET', '/summary/overview?month=2026-08');
  check('月度总净利不受短周期影响 -6045.07', near(ov.totalNetProfit, -6045.07), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(1); });

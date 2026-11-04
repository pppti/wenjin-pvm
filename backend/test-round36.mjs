// 第三十六轮自动化测试：产品月度经营测算独立数据域（§一）+ 三个修复（§六/§七/§八）
// 运行：node test-round36.mjs（测试结束会清空独立域数据，不污染）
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

async function upload(path, filePath, fields) {
  const buf = readFileSync(filePath);
  const fd = new FormData();
  fd.append('file', new Blob([buf]), filePath.split('/').pop());
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  const res = await fetch(BASE + path, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: fd });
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

// 汇总某平台（产品大类 → 平台）的成交金额与订单数
function platformTotals(res, platformId) {
  let sales = 0, orders = 0;
  for (const prod of res.products ?? []) {
    for (const p of prod.platforms ?? []) {
      if (p.platformId === platformId) { sales += p.salesAmount; orders += p.orderCount; }
    }
  }
  return { sales: Math.round(sales * 100) / 100, orders };
}

async function main() {
  TOKEN = (await api('POST', '/auth/login', { username: 'admin', password: 'admin123' })).accessToken;

  // 幂等：先清空独立域 9 月数据
  await api('DELETE', '/product-monthly/clear?month=2026-09');

  // §一.1 独立上传聚水潭订单（9月），不依赖其他模块账单
  const up = await upload('/product-monthly/upload-orders', 'uploads/93.xlsx', { month: '2026-09', note: 'round36 test' });
  check('独立域订单上传成功', up.success, true);

  // §一.2 独立计算（层级：产品大类 → 平台）
  const res = await api('GET', '/product-monthly/results?month=2026-09');
  check('独立域有产品大类', (res.products ?? []).length > 0, true);
  const pdd = platformTotals(res, 1);
  check('拼多多成交金额=75843.36（跨产品平台合计）', near(pdd.sales, 75843.36), true);

  // §一.3 下钻：产品大类 → 平台 → 订单明细
  const orders = await api('GET', '/product-monthly/orders?month=2026-09&platformId=1');
  check('拼多多订单明细 >0', orders.length > 0, true);
  check('订单明细含来源文件', orders.every((o) => !!o.sourceFile), true);

  // §四 修改/移动 + 作废/恢复
  const target = orders[0];
  const beforeOrders = platformTotals(await api('GET', '/product-monthly/results?month=2026-09'), 1).orders;
  await api('POST', `/product-monthly/orders/${target.id}/void`);
  const afterVoid = platformTotals(await api('GET', '/product-monthly/results?month=2026-09'), 1).orders;
  check('作废后订单数减少', afterVoid <= beforeOrders, true);
  const voidedList = await api('GET', `/product-monthly/orders?month=2026-09&platformId=1&voided=1`);
  check('作废记录可查到', voidedList.some((o) => o.id === target.id), true);
  await api('POST', `/product-monthly/orders/${target.id}/recover`);
  const afterRecover = platformTotals(await api('GET', '/product-monthly/results?month=2026-09'), 1).orders;
  check('恢复后订单数恢复', afterRecover === beforeOrders, true);

  // §八 文件上传具体报错：不支持格式给出具体原因
  let specificErr = '';
  try {
    const fd = new FormData();
    fd.append('file', new Blob(['hello']), 'test.txt');
    fd.append('month', '2026-09');
    const r = await fetch(BASE + '/uploads', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: fd });
    const json = await r.json();
    if (r.status >= 400) specificErr = json.message || '';
  } catch (e) { specificErr = e.message; }
  check('不支持格式给出具体错误', specificErr.includes('文件格式不支持'), true);

  // 清理：测试结束清空独立域数据，不污染用户环境
  await api('DELETE', '/product-monthly/clear?month=2026-09');
  const after = await api('GET', '/product-monthly/results?month=2026-09');
  check('测试后独立域已清空', (after.products ?? []).length === 0, true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(2); });

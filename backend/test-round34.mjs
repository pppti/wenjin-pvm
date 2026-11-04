// 第三十四轮自动化测试：销售与投流跨期核算强制规则（产品财务净销售额闭合 + 估算ROAS口径）
// 运行：node test-round34.mjs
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

  // §2.3 / §9.8：每个平台产品财务净销售额合计 = 平台正式净销售额（闭合）
  for (const month of ['2026-08', '2026-09']) {
    const fin = await api('GET', `/summary/product-financial?month=${month}`);
    for (const p of fin.platforms) {
      const sum = Math.round(p.products.reduce((s, x) => s + x.financialNet, 0) * 100) / 100;
      check(`${month} ${p.platformName} 产品财务净销售额闭合`, Math.abs(sum - p.confirmedNet) <= 0.01, true);
    }
    check(`${month} 财务闭合标记全为 true`, fin.platforms.every((p) => p.closed), true);
  }

  // §7.1/§9.7：独立数据域结果含「估算ROAS」，不含「广告归因」
  const res = await api('GET', '/product-monthly/results?month=2026-09');
  const anyProduct = (res.products ?? []).flatMap((p) => p.platforms ?? []).find((x) => x.adCost > 0);
  if (anyProduct) {
    check('结果含估算ROAS字段', 'roas' in anyProduct, true);
    check('结果含每件投流成本字段', 'adPerUnit' in anyProduct, true);
    check('效果说明标注非订单级归因', anyProduct.adEffectNote.includes('不代表订单级广告归因'), true);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('测试异常:', e.message); process.exit(2); });

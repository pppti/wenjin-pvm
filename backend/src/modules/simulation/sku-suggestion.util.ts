/** 核心品类词：品类不同默认不能自动归为同一产品 */
const CATEGORY_WORDS = ['面膜', '精华液', '精华', '乳液', '喷雾', '敷料', '面霜', '爽肤水', '洁面', '眼霜', '唇膜', '精华露', '清露'];

/** 营销/品牌/修饰词，标准化时剔除 */
const NOISE_WORDS = ['如知', '旗舰店', '限量', '专用', '必入', '温和', '舒缓', '补水', '保湿', '控油', '清爽', '无酸', '修护', '滋养', '维稳', '干皮', '祛痘', '精纯', '纯', '凝润', '微乳'];

/** 规格表达：盒数/片数/容量/瓶数 */
const SPEC_PATTERNS = [
  /\d+\s*盒装/,
  /\d+\s*盒/,
  /\d+\s*片/,
  /\d+\s*ml/i,
  /\d+\s*g(?!mt)/i,
  /\d+\s*瓶/,
  /\d+\s*支/,
];

export interface SkuMatch {
  skuId: number;
  sku: string;
  productId: number;
  productName: string;
  confidence: number; // 0~1
  reason: string;
}

/** 标准化商品名：去括号、营销词、品牌词、空格和标点 */
export function normalizeProductName(s: string): string {
  let t = String(s || '')
    .replace(/【[^】]*】/g, '')
    .replace(/[（()\[\]{}【】]/g, '')
    .replace(/[，。、,.!！?？:：;；'"“”‘’\-_/\s]+/g, '');
  for (const w of NOISE_WORDS) t = t.replace(new RegExp(w, 'g'), '');
  return t;
}

/** 提取核心品类（第一个命中的品类词） */
export function extractCategory(norm: string): string | null {
  for (const w of CATEGORY_WORDS) {
    if (norm.includes(w)) return w;
  }
  return null;
}

/** 提取规格（如 1盒/3盒/5盒/7片/50ml），返回规格文本或 null */
export function extractSpec(norm: string): string | null {
  for (const p of SPEC_PATTERNS) {
    const m = norm.match(p);
    if (m) return m[0].replace(/\s/g, '');
  }
  return null;
}

/** 去除核心品类词和规格后的剩余「系列关键词」 */
function extractSeries(norm: string, category: string | null, spec: string | null): string {
  let t = norm;
  if (category) t = t.replace(category, '');
  if (spec) t = t.replace(spec.replace(/\s/g, ''), '');
  return t;
}

/**
 * 根据「核心品类 + 系列关键词 + 规格」计算候选匹配，不直接保存。
 * 核心品类不同则返回空（不自动合并）；同品类按系列关键词重叠度打分。
 */
export function suggestSkuMatch(
  rawName: string,
  specs: Array<{ id: number; sku: string; name: string | null; productId: number; productName: string }>,
): SkuMatch[] {
  const norm = normalizeProductName(rawName);
  const category = extractCategory(norm);
  if (!category) return [];
  const spec = extractSpec(norm);
  const series = extractSeries(norm, category, spec);

  const matches: SkuMatch[] = [];
  for (const s of specs) {
    const sNorm = normalizeProductName(`${s.productName} ${s.name ?? ''} ${s.sku}`);
    const sCategory = extractCategory(sNorm);
    if (sCategory !== category) continue; // 核心品类不同，不合并

    const sSpec = extractSpec(sNorm);
    const sSeries = extractSeries(sNorm, sCategory, sSpec);

    // 置信度：规格一致加分，系列关键词重叠加分
    let score = 0;
    let reason = '';
    if (spec && sSpec && spec === sSpec) {
      score += 0.4;
      reason = '规格一致';
    } else if (spec && sSpec) {
      score += 0.1;
      reason = '品类一致';
    } else {
      reason = '品类一致';
    }
    // 系列关键词重叠：按字符重合度
    if (series && sSeries && series.length > 0) {
      const overlap = Array.from(series).filter((c) => sSeries.includes(c)).length;
      const ratio = overlap / Math.max(series.length, sSeries.length);
      score += ratio * 0.6;
    }
    // 直接款号相同（xrz-01 等）
    if (rawName.toLowerCase() === s.sku.toLowerCase()) score = 1;

    if (score > 0.35) {
      matches.push({ skuId: s.id, sku: s.sku, productId: s.productId, productName: s.productName, confidence: Math.min(1, score), reason });
    }
  }
  return matches.sort((a, b) => b.confidence - a.confidence);
}

import { BadRequestException } from '@nestjs/common';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const XLSX = require('xlsx');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ExcelJS = require('exceljs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const iconv = require('iconv-lite');

export interface BillSheet {
  name: string;
  headers: string[];
  rows: Record<string, any>[];
  /** 原始二维数组（未做表头对象化），用于汇总页等非表头结构的取值 */
  raw?: any[][];
}

export interface ParsedBill {
  sheets: BillSheet[];
  /** CSV 页脚的控制数（收入合计/支出合计/笔数），用于文件完整性校验 */
  footer?: { income?: number; expense?: number; incomeCount?: number; expenseCount?: number } | null;
}

/** 解析 CSV 页脚控制数，如「#收入合计：1312笔45198.25元」「#支出合计：311笔，共-8794.56元」 */
export function parseCsvFooter(text: string): { income?: number; expense?: number; incomeCount?: number; expenseCount?: number } | null {
  const out: Record<string, number> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('合计')) continue;
    const amt = line.match(/(-?\d+(?:\.\d+)?)元/);
    const cnt = line.match(/(\d+)笔/);
    if (line.includes('收入合计')) {
      if (amt) out.income = parseFloat(amt[1]);
      if (cnt) out.incomeCount = parseInt(cnt[1], 10);
    } else if (line.includes('支出合计')) {
      if (amt) out.expense = parseFloat(amt[1]);
      if (cnt) out.expenseCount = parseInt(cnt[1], 10);
    }
  }
  return out.income != null || out.expense != null ? out : null;
}

/** 用于探测表头行的关键词（各平台账单列名） */
const HEADER_KEYWORDS = [
  '平台名称', '所属平台', '平台站点', '订单来源', '类型', '账务类型', '动账场景', '业务类型', '项目',
  '收入金额', '支出金额', '动账金额', '金额', '订单号', '流水号', '款号', '商品名称',
  '快递价格', '操作费', '运费', '退款', '佣金', '手续费', '销售收入', '销售额', '已付金额', '卖家实收',
];

function headerScore(cells: any[]): number {
  let score = 0;
  for (const cell of cells) {
    if (HEADER_KEYWORDS.some((k) => String(cell ?? '').includes(k))) score++;
  }
  return score;
}

/** 平台导出的中文 CSV 常为 GBK 编码，自动识别并转 UTF-8 */
function decodeCsv(buffer: Buffer): string {
  const utf8 = buffer.toString('utf8');
  // UTF-8 解码出现替换符 �，说明不是 UTF-8，按 GBK 解码
  if (utf8.includes('�')) return iconv.decode(buffer, 'gbk');
  return utf8;
}

/** 把 exceljs 单元格值规范化（日期→ISO、富文本→字符串、公式→结果） */
function normalizeCell(v: any): any {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if ('result' in v) return normalizeCell(v.result);
    if ('richText' in v) return (v.richText || []).map((r: any) => r.text).join('');
    if ('text' in v) return v.text;
    return String(v);
  }
  return v;
}

/** 判断是否为注释/说明行（不应作为表头）：以「注/备注/说明」开头，或所有非空单元格内容相同（合并单元格注释） */
function isNoteRow(cells: any[]): boolean {
  const nonEmpty = (cells || []).filter((c) => String(c ?? '').trim() !== '');
  if (!nonEmpty.length) return false;
  const first = String(nonEmpty[0] ?? '').trim();
  if (/^(注|备注|说明|提示)/.test(first)) return true;
  const unique = new Set(nonEmpty.map((c) => String(c).trim()));
  if (nonEmpty.length >= 3 && unique.size === 1) return true;
  return false;
}

/** 把二维数组（aoa）转成 { headers, rows }，自动探测表头行 */
function buildSheet(name: string, aoa: any[][]): BillSheet {
  let headerIdx = 0;
  let bestScore = -1;
  const scan = Math.min(aoa.length, 40);
  for (let i = 0; i < scan; i++) {
    if (isNoteRow(aoa[i] || [])) continue; // 跳过底部「注：…」注释行（常含「佣金」等关键词干扰表头探测）
    const s = headerScore(aoa[i] || []);
    if (s > bestScore) {
      bestScore = s;
      headerIdx = i;
    }
  }

  const headerRow = aoa[headerIdx] || [];
  const headers = headerRow.map((c: any, idx: number) => {
    const t = String(c ?? '').trim();
    return t || `列${idx + 1}`;
  });

  const rows: Record<string, any>[] = [];
  for (let i = headerIdx + 1; i < aoa.length; i++) {
    const row = aoa[i];
    if (!row || row.every((c) => c === null || c === undefined || String(c).trim() === '')) {
      continue;
    }
    const obj: Record<string, any> = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx] ?? null;
    });
    rows.push(obj);
  }

  return { name, headers, rows, raw: aoa };
}

/** 解析 .xls / .xlsx / .csv 账单，支持多 sheet 与标题行探测 */
export async function parseBill(buffer: Buffer, filename: string): Promise<ParsedBill> {
  const ext = (filename.split('.').pop() || '').toLowerCase();

  if (ext === 'xlsx') {
    // xlsx 用 exceljs：部分文件（如聚水潭订单）工作表范围被写成 A1，
    // SheetJS 会只读到表头；exceljs 读实际数据节点，能拿到完整行列。
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const sheets = wb.worksheets
      .map((ws: any) => {
        const aoa: any[][] = [];
        ws.eachRow({ includeEmpty: false }, (row: any) => {
          const arr: any[] = [];
          for (let c = 1; c <= ws.columnCount; c++) {
            arr.push(normalizeCell(row.getCell(c).value));
          }
          aoa.push(arr);
        });
        return buildSheet(ws.name, aoa);
      })
      .filter((s: BillSheet) => s.rows.length > 0);
    if (!sheets.length) throw new BadRequestException('文件没有有效数据行');
    return { sheets };
  }

  // csv：用 csv-parse 保持文本原样（SheetJS 会把日期文本转成 Excel 序号）
  if (ext === 'csv') {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { parse } = require('csv-parse/sync');
    const text = decodeCsv(buffer);
    const firstLine = text.split(/\r?\n/)[0] ?? '';
    const delim = (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? '\t' : ',';
    const aoa = parse(text, { delimiter: delim, relax_column_count: true, skip_empty_lines: true }) as any[][];
    const sheet = buildSheet('Sheet1', aoa);
    if (!sheet.rows.length) throw new BadRequestException('文件没有有效数据行');
    return { sheets: [sheet], footer: parseCsvFooter(text) };
  }

  // xls（旧二进制）用 SheetJS
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });

  if (!workbook.SheetNames?.length) throw new BadRequestException('文件中没有数据');

  const sheets = workbook.SheetNames.map((name: string) => {
    const aoa = XLSX.utils.sheet_to_json(workbook.Sheets[name], {
      header: 1,
      defval: null,
    }) as any[][];
    return buildSheet(name, aoa);
  }).filter((s: BillSheet) => s.rows.length > 0);

  if (!sheets.length) throw new BadRequestException('文件没有有效数据行');
  return { sheets };
}

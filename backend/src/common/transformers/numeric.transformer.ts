/**
 * 将数据库返回的 decimal 字符串转为 number，
 * 避免 JSON 响应中出现金额字符串。
 */
export class ColumnNumericTransformer {
  to(data?: number | null): number | null {
    if (data === null || data === undefined) return null;
    return data;
  }

  from(data?: string | null): number | null {
    if (data === null || data === undefined) return null;
    return parseFloat(data);
  }
}

export const fmtMoney = (v?: number | null) =>
  (v ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtPercent = (v?: number | null) => `${((v ?? 0) * 100).toFixed(2)}%`;

export const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** 默认月份 = 上一个月（账单/经营数据按月上传，当前月份通常尚未形成完整数据） */
export const previousMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

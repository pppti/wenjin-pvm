import { Tag } from 'antd';

const MAP: Record<string, { color: string; text: string }> = {
  normal: { color: 'green', text: '正常' },
  warning: { color: 'orange', text: '预警' },
  severe: { color: 'red', text: '严重预警' },
  uncalculated: { color: 'default', text: '未计算' },
  unconfigured: { color: 'default', text: '未配置' },
  incomplete: { color: 'default', text: '数据不完整' },
};

export default function AlertTag({ level }: { level?: string }) {
  const c = MAP[level || ''] || MAP.normal;
  return <Tag color={c.color}>{c.text}</Tag>;
}

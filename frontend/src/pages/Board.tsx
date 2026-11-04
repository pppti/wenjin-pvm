import { useEffect, useState } from 'react';
import { Button, Card, Col, DatePicker, Empty, Modal, Row, Select, Space, Statistic, Table } from 'antd';
import { ArrowLeftOutlined, SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { getOverview, listPlatforms } from '../api';
import { fmtMoney } from '../utils/format';
import Chart from '../components/Chart';

const nowMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const addMonth = (m: string, delta: number) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const listMonths = (start: string, end: string) => {
  const out: string[] = [];
  let m = start;
  while (m <= end) { out.push(m); m = addMonth(m, 1); }
  return out;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

export default function Board() {
  const [form, setForm] = useState<{ range: [string, string]; platformId?: number }>({ range: [nowMonth(), nowMonth()], platformId: undefined });
  const [applied, setApplied] = useState<any>(null);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [queriedAt, setQueriedAt] = useState('');
  const [ovs, setOvs] = useState<any[]>([]);
  const [detail, setDetail] = useState<null | { type: string; title: string }>(null);

  useEffect(() => { listPlatforms().then((p: any) => setPlatforms(p)).catch(() => undefined); }, []);

  // 点查询后，按同一口径（getOverview 已确认经营数据）逐月拉取
  useEffect(() => {
    if (!applied) return;
    setLoading(true);
    setError('');
    const months = listMonths(applied.range[0], applied.range[1]);
    Promise.all(months.map((m) => getOverview(m).catch(() => null)))
      .then((list) => { setOvs(list); setQueriedAt(new Date().toLocaleString()); })
      .catch((e) => setError(e?.message || '查询失败'))
      .finally(() => setLoading(false));
  }, [applied]);

  const apply = () => setApplied({ ...form });
  const reset = () => {
    const f = { range: [nowMonth(), nowMonth()] as [string, string], platformId: undefined };
    setForm(f);
    setApplied({ ...f });
  };

  const months = applied ? listMonths(applied.range[0], applied.range[1]) : [];
  const platformName = applied?.platformId ? (platforms.find((p) => p.id === applied.platformId)?.name ?? '') : '';

  // 逐月聚合（按平台筛选）
  const monthly = months.map((m, i) => {
    const plats = (ovs[i]?.platforms ?? []).filter((p: any) => !applied?.platformId || p.platformId === applied.platformId);
    const s = (k: string) => r2(plats.reduce((a, p) => a + (p[k] ?? 0), 0));
    return {
      month: m,
      revenue: s('revenue'), refund: s('refund'), net: s('netRevenue'),
      expense: s('totalExpense'),
      goodsRevenue: s('goodsRevenue'), subsidy: s('subsidy'), feeReturn: s('feeReturn'), appeal: s('appeal'), otherRevenue: s('otherRevenue'),
      goodsRefund: s('goodsRefund'), couponRefund: s('couponRefund'),
      productCost: s('productCost'), adCost: s('adCost'), logisticsCost: s('logisticsCost'), otherCost: s('otherCost'), salaryCost: s('salaryCost'),
    };
  });

  const total = (k: string) => r2(monthly.reduce((a, m) => a + (m as any)[k], 0));
  const totalRevenue = total('revenue');
  const totalRefund = total('refund');
  const totalNet = total('net');
  const totalExpense = total('expense');

  // 平台对比（柱状图）：逐月聚合到平台
  const platformMap = new Map<string, any>();
  for (const ov of ovs) {
    for (const p of ov?.platforms ?? []) {
      if (applied?.platformId && p.platformId !== applied.platformId) continue;
      const cur = platformMap.get(p.name) ?? { name: p.name, revenue: 0, expense: 0, net: 0 };
      cur.revenue += p.revenue ?? 0;
      cur.expense += p.totalExpense ?? 0;
      cur.net += p.netRevenue ?? 0;
      platformMap.set(p.name, cur);
    }
  }
  const barRows = Array.from(platformMap.values()).map((r) => ({ ...r, revenue: r2(r.revenue), expense: r2(r.expense), net: r2(r.net) }));
  const barOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['收入', '支出', '净销售额'] },
    grid: { left: 70, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: barRows.map((r) => r.name) },
    yAxis: { type: 'value' },
    series: [
      { name: '收入', type: 'bar', data: barRows.map((r) => r.revenue) },
      { name: '支出', type: 'bar', data: barRows.map((r) => r.expense) },
      { name: '净销售额', type: 'bar', data: barRows.map((r) => r.net) },
    ],
  };

  const pieData = [
    { name: '商品成本', value: total('productCost') },
    { name: '投流费', value: total('adCost') },
    { name: '物流费', value: total('logisticsCost') },
    { name: '其他费用', value: total('otherCost') },
    { name: '工资', value: total('salaryCost') },
  ].filter((i) => i.value > 0);
  const pieOption = {
    tooltip: { trigger: 'item', formatter: '{b}: ¥{c} ({d}%)' },
    legend: { bottom: 0 },
    series: [{
      type: 'pie', radius: ['40%', '70%'], center: ['50%', '45%'], data: pieData,
    }],
  };

  const isSingle = applied && applied.range[0] === applied.range[1];
  const lineOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['收入', '支出', '净销售额'] },
    grid: { left: 70, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: monthly.map((m) => m.month) },
    yAxis: { type: 'value' },
    series: [
      { name: '收入', type: isSingle ? 'bar' : 'line', smooth: true, data: monthly.map((m) => m.revenue) },
      { name: '支出', type: isSingle ? 'bar' : 'line', smooth: true, data: monthly.map((m) => m.expense) },
      { name: '净销售额', type: isSingle ? 'bar' : 'line', smooth: true, data: monthly.map((m) => m.net) },
    ],
  };

  const periodLabel = applied ? (isSingle ? applied.range[0] : `${applied.range[0]} ~ ${applied.range[1]}`) : '';
  const noData = applied && !loading && !error && ovs.every((o) => !o || !(o.platforms?.length));

  // 组成明细
  const detailRows = (() => {
    if (!detail) return [];
    const sum = (k: string) => r2(monthly.reduce((a, m) => a + (m as any)[k], 0));
    if (detail.type === 'revenue') {
      return [
        { k: '商品销售收入', v: sum('goodsRevenue') },
        { k: '平台补贴/优惠券收入', v: sum('subsidy') },
        { k: '平台费用返还/分账返还', v: sum('feeReturn') },
        { k: '申诉补回', v: sum('appeal') },
        { k: '其他销售收入', v: sum('otherRevenue') },
        { k: '收入合计', v: totalRevenue, strong: true },
      ];
    }
    if (detail.type === 'refund') {
      return [
        { k: '商品退款', v: sum('goodsRefund') },
        { k: '优惠券退款扣回', v: sum('couponRefund') },
        { k: '退款合计', v: totalRefund, strong: true },
      ];
    }
    if (detail.type === 'expense') {
      const items = [
        { k: '商品成本', v: sum('productCost') },
        { k: '投流费', v: sum('adCost') },
        { k: '物流费', v: sum('logisticsCost') },
        { k: '其他经营费用', v: sum('otherCost') },
        { k: '工资', v: sum('salaryCost') },
      ];
      const t = totalExpense || 1;
      return items.map((i) => ({ k: i.k, v: i.v, pct: `${((i.v / t) * 100).toFixed(2)}%` })).concat([{ k: '支出合计', v: totalExpense, pct: '100.00%', strong: true }]);
    }
    return [];
  })();

  return (
    <div style={{ minHeight: '100vh', background: '#f5f5f5', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ color: '#0b0b0b', margin: 0, fontSize: 24 }}>问金pvm · 经营看板</h1>
        <Link to="/dashboard"><Button icon={<ArrowLeftOutlined />}>返回后台</Button></Link>
      </div>

      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap>
          <span>时间：</span>
          <DatePicker.RangePicker
            picker="month" size="small" value={[dayjs(form.range[0]), dayjs(form.range[1])]} allowClear={false}
            onChange={(v: any) => v && v[0] && v[1] && setForm((f) => ({ ...f, range: [v[0].format('YYYY-MM'), v[1].format('YYYY-MM')] }))}
          />
          <span style={{ marginLeft: 8 }}>平台：</span>
          <Select size="small" style={{ width: 130 }} allowClear placeholder="全平台" value={form.platformId} onChange={(v) => setForm((f) => ({ ...f, platformId: v }))} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          <Button type="primary" icon={<SearchOutlined />} loading={loading} onClick={apply}>查询</Button>
          <Button onClick={reset}>重置</Button>
        </Space>
      </Card>

      <div style={{ color: '#52514e', fontSize: 12, marginBottom: 16 }}>
        统计周期：{periodLabel || '—'} · 平台：{platformName || '全平台'} · 口径：与总看板一致的已确认经营数据（资金结算口径） · 查询时间：{queriedAt || '尚未查询'}
      </div>

      {error && <Card size="small" style={{ marginBottom: 16, borderColor: '#cf1322' }}><div style={{ color: '#cf1322' }}>查询失败：{error}</div></Card>}

      {noData ? (
        <Empty description="当前时间范围暂无已确认数据" style={{ marginTop: 40 }} />
      ) : (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={8}><Card hoverable onClick={() => setDetail({ type: 'revenue', title: '收入组成' })}><Statistic title="收入" value={totalRevenue} precision={2} /></Card></Col>
            <Col xs={8}><Card hoverable onClick={() => setDetail({ type: 'refund', title: '退款组成' })}><Statistic title="退款" value={totalRefund} precision={2} /></Card></Col>
            <Col xs={8}><Card hoverable onClick={() => setDetail({ type: 'expense', title: '支出组成' })}><Statistic title="支出" value={totalExpense} precision={2} /></Card></Col>
          </Row>
          <div style={{ textAlign: 'center', margin: '12px 0', color: '#52514e' }}>
            净销售额 = 收入 {fmtMoney(totalRevenue)} − 退款 {fmtMoney(totalRefund)} = <b style={{ color: '#0b0b0b' }}>{fmtMoney(totalNet)}</b>（与总看板一致）
          </div>

          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}><Card title={`平台对比（${periodLabel}）`} size="small"><Chart option={barOption} height={320} /></Card></Col>
            <Col xs={24} md={12}><Card title={`支出结构（${periodLabel}）`} size="small"><Chart option={pieOption} height={320} /></Card></Col>
          </Row>

          <Card title={isSingle ? `${periodLabel} 收入、支出与净销售额对比` : `月度趋势（${periodLabel}）`} size="small" style={{ marginTop: 16 }}>
            <Chart option={lineOption} height={300} />
            {!isSingle && (
              <div style={{ marginTop: 8, color: '#52514e', textAlign: 'center' }}>
                区间合计：收入 {fmtMoney(totalRevenue)} · 支出 {fmtMoney(totalExpense)} · 净销售额 {fmtMoney(totalNet)}
              </div>
            )}
          </Card>
        </>
      )}

      <Modal open={!!detail} title={detail?.title} footer={null} onCancel={() => setDetail(null)}>
        <Table
          rowKey="k" size="small" pagination={false}
          dataSource={detailRows}
          columns={[
            { title: '项目', dataIndex: 'k', render: (v: string, r: any) => (r.strong ? <b>{v}</b> : v) },
            { title: '金额', dataIndex: 'v', align: 'right', render: (v: number, r: any) => (r.strong ? <b>{fmtMoney(v)}</b> : fmtMoney(v)) },
            ...(detail?.type === 'expense' ? [{ title: '占比', dataIndex: 'pct', align: 'right' as const }] : []),
          ]}
        />
      </Modal>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, DatePicker, Select, Space, Table, Tag, Alert, Row, Col, Statistic } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs, { Dayjs } from 'dayjs';
import { getShortCycleReport, getShortCycleStatus, listPlatforms, listShortCycleAdCosts } from '../api';
import { fmtMoney } from '../utils/format';

const fmtDate = (d: Dayjs) => d.format('YYYY-MM-DD');
function weekRange(offset: number) {
  const now = dayjs();
  const monday = now.subtract((now.day() + 6) % 7, 'day').add(offset * 7, 'day');
  return { start: fmtDate(monday), end: fmtDate(monday.add(6, 'day')) };
}
const PERIOD_PRESETS = [
  { label: '本周（进行中）', value: 'thisWeek' },
  { label: '上周', value: 'lastWeek' },
  { label: '本月截至昨日', value: 'monthToDate' },
  { label: '自定义', value: 'custom' },
];
function periodOf(preset: string, custom: [Dayjs | null, Dayjs | null]) {
  if (preset === 'thisWeek') return weekRange(0);
  if (preset === 'lastWeek') return weekRange(-1);
  if (preset === 'monthToDate') { const now = dayjs(); return { start: fmtDate(now.startOf('month')), end: fmtDate(now.subtract(1, 'day')) }; }
  return { start: custom[0] ? fmtDate(custom[0]) : '', end: custom[1] ? fmtDate(custom[1]) : '' };
}

export default function ShortCyclePlatform() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [preset, setPreset] = useState('lastWeek');
  const [custom, setCustom] = useState<[Dayjs | null, Dayjs | null]>([null, null]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [status, setStatus] = useState<any>(null);
  const [adList, setAdList] = useState<any[]>([]);
  const { start, end } = useMemo(() => periodOf(preset, custom), [preset, custom]);
  const platformId = Number(id);

  useEffect(() => {
    if (!start || !end || !platformId) return;
    getShortCycleReport(start, end, platformId).then((d: any) => setReport(d)).catch(() => undefined);
    getShortCycleStatus(start, end).then((d: any) => setStatus(d)).catch(() => undefined);
    listShortCycleAdCosts(start, end, platformId).then((d: any) => setAdList(d)).catch(() => undefined);
  }, [start, end, platformId]);
  useEffect(() => { listPlatforms().then((p: any) => setPlatforms(p)); }, []);

  const pname = platforms.find((p) => p.id === platformId)?.name ?? `#${platformId}`;
  const pendingAd = adList.filter((a) => a.productId == null && a.status === 'confirmed');

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Button onClick={() => navigate('/short-cycle')}>← 返回全部平台</Button>
        <Tag color="blue">短周期单平台 · {pname}</Tag>
        <span>统计周期：</span>
        <Select style={{ width: 160 }} value={preset} onChange={setPreset} options={PERIOD_PRESETS} />
        {preset === 'custom' && (<><DatePicker value={custom[0]} onChange={(d) => setCustom([d, custom[1]])} /><span>至</span><DatePicker value={custom[1]} onChange={(d) => setCustom([custom[0], d])} /></>)}
        <span style={{ color: '#888' }}>{start} 至 {end}</span>
      </Space>

      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="经营预估数据，未完成月度关账，不作为最终财务结果" />

      {report && (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={12} md={4}><Card><Statistic title="销售额" value={report.total.seller} precision={2} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="净销售额" value={report.total.netRevenue} precision={2} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="销量" value={report.total.quantity} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="订单数" value={report.total.orders} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="投流费用" value={report.total.adCost} precision={2} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="估算ROAS" value={report.total.roas != null ? report.total.roas.toFixed(2) : '-'} /></Card></Col>
        </Row>
      )}

      {pendingAd.length > 0 && (
        <Card title={`待映射投流（${pendingAd.length} 条 / ${fmtMoney(pendingAd.reduce((a, r) => a + (r.amount ?? 0), 0))}）`} size="small" style={{ marginBottom: 16 }}>
          <Table rowKey="id" size="small" dataSource={pendingAd} pagination={false} columns={[
            { title: '推广商品ID/名称', render: (_: any, r: any) => r.account || r.productName || '-' },
            { title: '金额', dataIndex: 'amount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
          ]} />
        </Card>
      )}

      <Card title="产品表现">
        <Table
          rowKey="productId"
          dataSource={report?.products ?? []}
          pagination={{ pageSize: 20 }}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: '产品', dataIndex: 'name', fixed: 'left', width: 160 },
            { title: '销量', dataIndex: 'quantity', align: 'right', width: 80 },
            { title: '订单数', dataIndex: 'orders', align: 'right', width: 80 },
            { title: '净销售额', dataIndex: 'netRevenue', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
            { title: '投流费', dataIndex: 'adCost', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '估算ROAS', dataIndex: 'roas', align: 'right', width: 90, render: (v: number | null) => (v != null ? v.toFixed(2) : '—') },
          ]}
        />
      </Card>
    </div>
  );
}

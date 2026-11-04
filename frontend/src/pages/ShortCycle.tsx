import { useEffect, useMemo, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Statistic, Table, Tabs, Tag, message, Alert, Row, Col, Tooltip, Upload as AntUpload } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs, { Dayjs } from 'dayjs';
import {
  confirmShortCycleNoAd, getShortCycleReport, getShortCycleStatus, getShortCycleTrend, listPlatforms, listProducts,
  listShortCycleAdCosts, listShortCycleNoAds, mapShortCycleAd, recoverShortCycleAd, saveShortCycleAd,
  uploadShortCycleAd, uploadShortCycleOrders, voidShortCycleAd, revokeShortCycleNoAd,
  listShortCycleOrders, getShortCycleSkuAnalysis, editShortCycleOrder, voidShortCycleOrder, recoverShortCycleOrder,
  clearShortCycleData, deleteShortCycleAd,
  previewShortCycleAd, saveShortCycleAdCorrection, deleteShortCycleAdCorrection,
  uploadShortCycleLogistics, saveShortCycleLogistics, listShortCycleLogistics, voidShortCycleLogistics, recoverShortCycleLogistics, deleteShortCycleLogistics,
} from '../api';
import { fmtMoney, fmtPercent } from '../utils/format';
import Chart from '../components/Chart';

const fmtDate = (d: Dayjs) => d.format('YYYY-MM-DD');

function weekRange(offset: number): { start: string; end: string } {
  const now = dayjs();
  // 周一至周日：day() 0=周日/1=周一/…/6=周六，回退 (day+6)%7 天得到本周周一
  const monday = now.subtract((now.day() + 6) % 7, 'day').add(offset * 7, 'day');
  return { start: fmtDate(monday), end: fmtDate(monday.add(6, 'day')) };
}

const PERIOD_PRESETS: Array<{ label: string; value: string }> = [
  { label: '本周（进行中）', value: 'thisWeek' },
  { label: '上周', value: 'lastWeek' },
  { label: '本月截至昨日', value: 'monthToDate' },
  { label: '自定义', value: 'custom' },
];

function periodOf(preset: string, custom: [Dayjs | null, Dayjs | null]): { start: string; end: string } {
  if (preset === 'thisWeek') return weekRange(0);
  if (preset === 'lastWeek') return weekRange(-1);
  if (preset === 'monthToDate') {
    const now = dayjs();
    return { start: fmtDate(now.startOf('month')), end: fmtDate(now.subtract(1, 'day')) };
  }
  return { start: custom[0] ? fmtDate(custom[0]) : '', end: custom[1] ? fmtDate(custom[1]) : '' };
}

export default function ShortCycle() {
  const navigate = useNavigate();
  const [preset, setPreset] = useState('lastWeek');
  const [custom, setCustom] = useState<[Dayjs | null, Dayjs | null]>([null, null]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [reportStatus, setReportStatus] = useState<any>(null);
  const [status, setStatus] = useState<any>(null);
  const [adList, setAdList] = useState<any[]>([]);
  const [noAdList, setNoAdList] = useState<any[]>([]);
  const [noAdRecords, setNoAdRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [adModal, setAdModal] = useState<any>(null);
  const [adForm] = Form.useForm();
  const [adPreview, setAdPreview] = useState<any>(null);
  const [adPreviewLoading, setAdPreviewLoading] = useState(false);
  const [adCorrection, setAdCorrection] = useState<any>(null);
  const [adCorrectionForm] = Form.useForm();
  const [orderList, setOrderList] = useState<any[]>([]);
  const [orderEdit, setOrderEdit] = useState<any>(null);
  const [orderDrill, setOrderDrill] = useState<any>(null);
  const [orderForm] = Form.useForm();
  const [orderPlatformFilter, setOrderPlatformFilter] = useState<number | null>(null);
  const [logisticsList, setLogisticsList] = useState<any[]>([]);
  const [logisticsModal, setLogisticsModal] = useState<any>(null);
  const [logisticsForm] = Form.useForm();
  const [prodNoAdOpen, setProdNoAdOpen] = useState<number | null>(null);
  const [prodNoAdSelected, setProdNoAdSelected] = useState<number[]>([]);
  const [trend, setTrend] = useState<any>(null);
  const [upPreset, setUpPreset] = useState('lastWeek');
  const [upCustom, setUpCustom] = useState<[Dayjs | null, Dayjs | null]>([null, null]);
  const [platformFilter, setPlatformFilter] = useState<number | null>(null);
  const [activeKey, setActiveKey] = useState('report');

  const { start, end } = useMemo(() => periodOf(preset, custom), [preset, custom]);
  const { start: upStart, end: upEnd } = useMemo(() => periodOf(upPreset, upCustom), [upPreset, upCustom]);

  const loadReport = () => {
    if (!start || !end) return;
    setLoading(true);
    getShortCycleReport(start, end, platformFilter ?? undefined).then((d: any) => setReport(d)).catch(() => undefined);
    getShortCycleStatus(start, end).then((d: any) => setReportStatus(d)).catch(() => undefined).finally(() => setLoading(false));
  };
  useEffect(loadReport, [start, end, platformFilter]);

  const loadUpload = () => {
    if (!upStart || !upEnd) return;
    setLoading(true);
    getShortCycleStatus(upStart, upEnd).then((d: any) => { setStatus(d); setNoAdList(d.platformStatus ?? []); }).catch(() => undefined);
    listShortCycleAdCosts(upStart, upEnd).then((d: any) => setAdList(d)).catch(() => undefined);
    listShortCycleNoAds(upStart, upEnd).then((d: any) => setNoAdRecords(d)).catch(() => undefined);
    listShortCycleOrders(upStart, upEnd).then((d: any) => setOrderList(d ?? [])).catch(() => undefined);
    listShortCycleLogistics(upStart, upEnd).then((d: any) => setLogisticsList(d ?? [])).catch(() => undefined).finally(() => setLoading(false));
    // 修正/作废/恢复后同步刷新经营快报（异常提醒重新计算，已处理的异常不再重复）
    if (start && end) getShortCycleReport(start, end, platformFilter ?? undefined).then((d: any) => setReport(d)).catch(() => undefined);
  };
  useEffect(loadUpload, [upStart, upEnd]);
  useEffect(() => {
    listPlatforms().then((p: any) => setPlatforms(p));
    listProducts().then((p: any) => setProducts(p));
  }, []);

  const uploadOrders = async (file: File) => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('start', upStart);
      fd.append('end', upEnd);
      const res: any = await uploadShortCycleOrders(fd);
      if (res.duplicate) message.warning(res.message ?? '该文件已导入过');
      else message.success(`已导入：新增 ${res.added}，更新 ${res.updated}，重复未变化 ${res.unchanged}，待映射 ${res.unmapped}`);
      loadUpload();
    } catch (e: any) {
      message.error(`聚水潭订单上传失败：${e?.message || '请检查文件格式或网络'}`);
    }
  };

  const uploadLogistics = async (file: File) => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('start', upStart);
      fd.append('end', upEnd);
      const res: any = await uploadShortCycleLogistics(fd);
      if (res.imported === 0) message.warning('未识别到物流费：请确认文件包含「平台 + 物流费/快递费/运费/金额」列');
      else message.success(`已导入物流费 ${res.imported} 条（合计 ${fmtMoney(res.totalAmount)}）${res.unmapped ? `，${res.unmapped} 条平台未识别` : ''}`);
      loadUpload();
    } catch (e: any) {
      message.error(`物流费上传失败：${e?.message || '请检查文件格式或网络'}`);
    }
  };

  const submitLogisticsManual = async () => {
    const v = await logisticsForm.validateFields();
    await saveShortCycleLogistics({ id: logisticsModal?.id, ...v, periodStart: upStart, periodEnd: upEnd });
    message.success('已保存物流费');
    setLogisticsModal(null);
    logisticsForm.resetFields();
    loadUpload();
  };

  const buildAdFd = (file: File, platformId: number, kind: 'interval' | 'cumulative') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('start', upStart);
    fd.append('end', upEnd);
    fd.append('platformId', String(platformId));
    fd.append('kind', kind);
    return fd;
  };

  const uploadAd = async (file: File, platformId: number, kind: 'interval' | 'cumulative') => {
    // 上传前先预览核对（§3.1），确认后才入账
    setAdPreviewLoading(true);
    const preview: any = await previewShortCycleAd(buildAdFd(file, platformId, kind)).catch(() => null);
    setAdPreviewLoading(false);
    if (preview) setAdPreview({ file, platformId, kind, ...preview });
  };

  const confirmAdUpload = async () => {
    if (!adPreview) return;
    const res: any = await uploadShortCycleAd(buildAdFd(adPreview.file, adPreview.platformId, adPreview.kind));
    if (res.duplicate) { message.warning(res.message ?? '该文件已导入过'); }
    else message.success(`已导入投流 ${res.imported} 条（映射 ${res.mapped}，待映射 ${res.pending}，合计 ${fmtMoney(res.totalAmount)}）`);
    setAdPreview(null);
    loadUpload();
  };

  const openAdCorrection = (r: any) => {
    setAdCorrection(r);
    adCorrectionForm.setFieldsValue({
      productId: r.effectiveProductId ?? r.productId ?? undefined,
      amount: r.effectiveAmount ?? r.amount,
      reason: r.source === 'file' ? '修正文件导入投流' : undefined,
      note: '',
    });
  };

  const submitAdCorrection = async () => {
    const v = await adCorrectionForm.validateFields();
    await saveShortCycleAdCorrection(adCorrection.id, { productId: v.productId ?? null, amount: v.amount, reason: v.reason, note: v.note });
    message.success('修正单已保存（原始记录不变，汇总按有效版本统计）');
    setAdCorrection(null);
    loadUpload();
  };

  const submitAd = async () => {
    const v = await adForm.validateFields();
    await saveShortCycleAd({ ...v, periodStart: upStart, periodEnd: upEnd, platformId: adModal.platformId });
    message.success('已录入投流');
    setAdModal(null);
    adForm.resetFields();
    loadUpload();
  };

  const confirmNoAd = async (platformId: number) => {
    const res: any = await confirmShortCycleNoAd({ periodStart: upStart, periodEnd: upEnd, platformId, note: '本周期整平台无投流' });
    if (res.conflict) {
      message.warning(`该平台已有 ${fmtMoney(res.conflictAmount)} 元投流，不能直接确认无投流`);
    } else {
      message.success('已确认该平台本周期无投流');
      loadUpload();
    }
  };

  const submitProductNoAd = async () => {
    if (!prodNoAdOpen || !prodNoAdSelected.length) return;
    for (const pid of prodNoAdSelected) {
      await confirmShortCycleNoAd({ periodStart: upStart, periodEnd: upEnd, platformId: prodNoAdOpen, productId: pid, note: '产品级确认无投流' });
    }
    message.success(`已确认 ${prodNoAdSelected.length} 个产品无投流`);
    setProdNoAdOpen(null);
    setProdNoAdSelected([]);
    loadUpload();
  };

  const pname = (pid: number) => platforms.find((p) => p.id === pid)?.name ?? `#${pid}`;

  const UploadButton = ({ onUpload, text }: { onUpload: (f: File) => Promise<void>; text: string }) => (
    <AntUpload beforeUpload={(f) => { onUpload(f as any); return false; }} showUploadList={false} maxCount={1}>
      <Button icon={<InboxOutlined />} size="small">{text}</Button>
    </AntUpload>
  );

  return (
    <div>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="经营预估数据，未完成月度关账，不作为最终财务结果" />
      <Space style={{ marginBottom: 16 }} wrap>
        <span>统计周期：</span>
        <Select style={{ width: 160 }} value={preset} onChange={setPreset} options={PERIOD_PRESETS} />
        {preset === 'custom' && (
          <>
            <DatePicker value={custom[0]} onChange={(d) => setCustom([d, custom[1]])} />
            <span>至</span>
            <DatePicker value={custom[1]} onChange={(d) => setCustom([custom[0], d])} />
          </>
        )}
        <span style={{ color: '#888' }}>{start} 至 {end}</span>
      </Space>

      <Tabs
        activeKey={activeKey}
        onChange={setActiveKey}
        items={[
          {
            key: 'report',
            label: '经营快报',
            children: (
              <div>
                <Space style={{ marginBottom: 16 }} wrap>
                  <span>平台：</span>
                  <Select allowClear placeholder="全部平台" style={{ width: 140 }} value={platformFilter} onChange={(v) => setPlatformFilter(v ?? null)} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
                  <Button size="small" type="primary" onClick={() => setActiveKey('upload')}>查看/修正本周期数据明细 →</Button>
                </Space>
                {report && (
                  <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                    <Col xs={12} md={4}><Card><Statistic title="销售额" value={report.total.seller} precision={2} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="净销售额" value={report.total.netRevenue} precision={2} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="销量" value={report.total.quantity} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="订单数" value={report.total.orders} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="退款" value={report.total.refund} precision={2} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="退款率" value={fmtPercent(report.total.refundRate)} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="投流费用" value={report.total.adCost} precision={2} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="估算ROAS" value={report.total.roas != null ? report.total.roas.toFixed(2) : '-'} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="每单投流成本" value={report.total.adPerOrder} precision={2} /></Card></Col>
                    <Col xs={12} md={4}><Card><Statistic title="物流费" value={report.total.logisticsCost} precision={2} /></Card></Col>
                  </Row>
                )}
                {report && report.platforms?.length > 0 && (
                  <Card size="small" title="平台对比" style={{ marginBottom: 16 }}>
                    <Table
                      rowKey="platformId"
                      size="small"
                      dataSource={report.platforms}
                      pagination={false}
                      onRow={(r) => ({ style: { cursor: 'pointer' }, onClick: () => setPlatformFilter(platformFilter === r.platformId ? null : r.platformId) })}
                      columns={[
                        { title: '平台', dataIndex: 'name', width: 90 },
                        { title: '销售额', dataIndex: 'seller', align: 'right', render: (v: number) => fmtMoney(v) },
                        { title: '退款', dataIndex: 'refund', align: 'right', render: (v: number) => fmtMoney(v) },
                        { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => <b>{fmtMoney(v)}</b> },
                        { title: '销量', dataIndex: 'quantity', align: 'right', width: 70 },
                        { title: '订单数', dataIndex: 'orders', align: 'right', width: 70 },
                        { title: '投流', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
                        { title: '物流费', dataIndex: 'logisticsCost', align: 'right', render: (v: number) => fmtMoney(v) },
                        { title: '估算ROAS', dataIndex: 'roas', align: 'right', width: 90, render: (v: number | null) => (v != null ? v.toFixed(2) : '—') },
                        { title: '数据状态', dataIndex: 'adStatus', width: 110, render: (v: string) => v === 'no_ad' ? <Tag color="green">已确认无投流</Tag> : v === 'has_ad' ? <Tag color="geekblue">有投流</Tag> : <Tag color="orange">待补充</Tag> },
                        { title: '操作', width: 90, render: (_: any, r: any) => <a onClick={(e) => { e.stopPropagation(); navigate(`/short-cycle/platform/${r.platformId}`); }}>详情 →</a> },
                      ]}
                    />
                  </Card>
                )}
                {reportStatus && !reportStatus.complete && (
                  <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`数据不完整：${reportStatus.orderUploaded ? '' : '未上传聚水潭订单；'}${reportStatus.missing?.length ? `缺投流平台：${reportStatus.missing.join('、')}` : ''}${reportStatus.pendingAd > 0 ? `；待映射投流 ${fmtMoney(reportStatus.pendingAd)}` : ''}`} action={reportStatus.pendingAd > 0 ? <Button size="small" onClick={() => setActiveKey('upload')}>去处理待映射 →</Button> : undefined} />
                )}
                {report?.anomalies?.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <b style={{ color: '#d46b08' }}>异常提醒：</b>
                    <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
                      {report.anomalies.map((a: any, i: number) => (
                        <li key={i} style={{ color: a.level === 'danger' ? '#cf1322' : '#d46b08', marginBottom: 4 }}>
                          {a.message}
                          {a.platformId != null && (
                            <Button size="small" type="link" onClick={() => { setActiveKey('upload'); setOrderPlatformFilter(a.platformId); }}>处理 →</Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Table
                  rowKey="productId"
                  dataSource={report?.products ?? []}
                  loading={loading}
                  pagination={{ pageSize: 20 }}
                  scroll={{ x: 'max-content' }}
                  expandable={{
                    expandedRowRender: (r: any) => (
                      <div>
                        <div style={{ margin: '8px 0', fontWeight: 600 }}>按平台</div>
                        <Table
                          rowKey="platformId"
                          size="small"
                          dataSource={r.platforms ?? []}
                          pagination={false}
                          columns={[
                            { title: '平台', dataIndex: 'platformName', width: 90 },
                            { title: '销量', dataIndex: 'quantity', align: 'right', width: 80 },
                            { title: '订单数', dataIndex: 'orders', align: 'right', width: 80 },
                            { title: '净销售额', dataIndex: 'netRevenue', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                            { title: '投流费', dataIndex: 'adCost', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                            { title: '操作', width: 90, render: (_: any, p: any) => <a onClick={async () => { const list: any = await listShortCycleOrders(start, end, p.platformId, r.productId); setOrderDrill({ productName: r.name, platformName: p.platformName, platformId: p.platformId, productId: r.productId, orders: list ?? [] }); }}>订单明细</a> },
                          ]}
                        />
                        <div style={{ margin: '12px 0 8px', fontWeight: 600 }}>按规格/SKU（同 SKU 跨平台合并）</div>
                        <Table
                          rowKey={(s: any) => `${s.skuId ?? 'null'}`}
                          size="small"
                          dataSource={r.skus ?? []}
                          pagination={false}
                          columns={[
                            { title: '规格', dataIndex: 'specName', width: 110 },
                            { title: 'SKU编码', dataIndex: 'skuCode', width: 120, render: (v: string) => v || '—' },
                            { title: '换算系数', dataIndex: 'conversionFactor', align: 'right', width: 85 },
                            { title: '销售份数', dataIndex: 'quantity', align: 'right', width: 90 },
                            { title: '基础单位销量', dataIndex: 'baseQuantity', align: 'right', width: 110 },
                            { title: '订单数', dataIndex: 'orderCount', align: 'right', width: 80 },
                            { title: '销售额', dataIndex: 'seller', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                            { title: '退款', dataIndex: 'refund', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
                            { title: '净销售额', dataIndex: 'netRevenue', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                          ]}
                        />
                      </div>
                    ),
                  }}
                  columns={[
                    { title: '产品', dataIndex: 'name', fixed: 'left', width: 160, render: (v: any, r: any) => <a onClick={async (e) => { e.stopPropagation(); const t = await getShortCycleTrend(r.productId, end); setTrend({ productId: r.productId, name: r.name, points: t.points }); }}>{v}</a> },
                    { title: '销量', dataIndex: 'quantity', align: 'right', width: 80 },
                    { title: '订单数', dataIndex: 'orders', align: 'right', width: 80 },
                    { title: '净销售额', dataIndex: 'netRevenue', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                    { title: '投流费', dataIndex: 'adCost', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                    { title: '估算ROAS', dataIndex: 'roas', align: 'right', width: 90, render: (v: number | null) => (v != null ? v.toFixed(2) : '—') },
                    { title: '每单投流成本', dataIndex: 'adPerOrder', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                    { title: '净销售额较上周期变化', dataIndex: 'changePct', align: 'right', width: 150, render: (_v: number | null, r: any) => {
                      const ps = report?.periodStart, pe = report?.periodEnd, ppS = report?.prevPeriodStart, ppE = report?.prevPeriodEnd;
                      const detail = (
                        <div style={{ textAlign: 'left', lineHeight: 1.8 }}>
                          <div>本周期：{ps} 至 {pe}</div>
                          <div>上周期：{ppS} 至 {ppE}</div>
                          <div>本周期净销售额：{fmtMoney(r.netRevenue)}</div>
                          <div>上周期净销售额：{r.prevNet != null ? fmtMoney(r.prevNet) : '无数据'}</div>
                          <div>上期数据来源：{r.prevSource === 'monthly' ? <span style={{ color: '#d46b08' }}>月度数据折算（参考，非短周期）</span> : r.prevSource === 'short_cycle' ? '短周期订单' : '—'}</div>
                          {r.changeType === 'pct' && (
                            <>
                              <div>差额：{fmtMoney(r.netRevenue - r.prevNet)}</div>
                              <div>环比 = (本周期 − 上周期) ÷ 上周期 × 100% = {r.changePct > 0 ? '+' : ''}{r.changePct}%</div>
                            </>
                          )}
                        </div>
                      );
                      if (r.changeType === 'insufficient') return <Tooltip title={detail}><span style={{ color: '#999' }}>上周期数据不足</span></Tooltip>;
                      if (r.changeType === 'new') return <Tooltip title={detail}><Tag color="geekblue">新增</Tag></Tooltip>;
                      if (r.changeType === 'zero') return <Tooltip title={detail}><span style={{ color: '#999' }}>—</span></Tooltip>;
                      const v = r.changePct;
                      return (
                        <Tooltip title={detail}>
                          <span style={{ color: v > 0 ? '#cf1322' : v < 0 ? '#389e0d' : '#999' }}>{v > 0 ? '▲' : v < 0 ? '▼' : ''}{v > 0 ? '+' : ''}{v}%</span>
                          {r.prevSource === 'monthly' && <span style={{ color: '#d46b08', marginLeft: 2 }}>*</span>}
                        </Tooltip>
                      );
                    } },
                  ]}
                />
                {report?.unmappedProducts && (
                  <Alert type="warning" showIcon style={{ marginTop: 12 }} message={`有商品未映射到标准产品（销量差 ${report.conservation?.quantityDiff ?? 0} 件 / 销售额差 ${fmtMoney(report.conservation?.sellerDiff ?? 0)}），其销量未计入任何产品。`} action={<Button size="small" type="primary" onClick={() => navigate('/upload')}>去「数据上传 → SKU 别名映射」处理 →</Button>} />
                )}
                {report?.conservation && !report.conservation.passed && !report.unmappedProducts && (
                  <Alert type="error" showIcon style={{ marginTop: 12 }} message={`产品合计守恒校验失败：销量差 ${report.conservation.quantityDiff}、销售额差 ${fmtMoney(report.conservation.sellerDiff)}、退款差 ${fmtMoney(report.conservation.refundDiff)}`} />
                )}
              </div>
            ),
          },
          {
            key: 'upload',
            label: '短周期数据上传',
            children: (
              <div>
                <Space style={{ marginBottom: 16 }} wrap>
                  <span>上传周期：</span>
                  <Select style={{ width: 160 }} value={upPreset} onChange={setUpPreset} options={PERIOD_PRESETS} />
                  {upPreset === 'custom' && (
                    <>
                      <DatePicker value={upCustom[0]} onChange={(d) => setUpCustom([d, upCustom[1]])} />
                      <span>至</span>
                      <DatePicker value={upCustom[1]} onChange={(d) => setUpCustom([upCustom[0], d])} />
                    </>
                  )}
                  <span style={{ color: '#888' }}>{upStart} 至 {upEnd}</span>
                  <Popconfirm title={`清理 ${upStart} 至 ${upEnd} 的短周期数据？将物理删除该日期内的订单/投流/物流费与上传记录（不可恢复），不影响月度账`} onConfirm={async () => { const r: any = await clearShortCycleData(upStart, upEnd); message.success(`已清理：订单 ${r.ordersCleared} 条、投流 ${r.adCleared} 条、物流费 ${r.logisticsCleared ?? 0} 条、上传记录 ${r.uploadsCleared ?? 0} 条`); loadUpload(); }}>
                    <Button size="small" danger>一键清理本周期数据</Button>
                  </Popconfirm>
                </Space>
                <Card title="聚水潭订单上传（一份订单表自动拆分四个平台）" style={{ marginBottom: 16 }}>
                  <UploadButton onUpload={uploadOrders} text="选择聚水潭订单文件" />
                </Card>
                <Card title="四个平台投流状态">
                  <Row gutter={[16, 16]}>
                    {platforms.map((p) => {
                      const st = status?.platformStatus?.find((s: any) => s.platformId === p.id);
                      const noAd = st?.status === 'no_ad';
                      const hasAd = st?.status === 'has_ad';
                      const platAd = adList.filter((a) => a.platformId === p.id && a.status === 'confirmed');
                      return (
                        <Col xs={24} md={12} key={p.id}>
                          <Card size="small" title={p.name} extra={<Tag color={noAd ? 'green' : hasAd ? 'geekblue' : 'orange'}>{noAd ? '无投流' : hasAd ? '已上传/已录入' : '待补充'}</Tag>}>
                            <Space wrap>
                              <UploadButton onUpload={(f) => uploadAd(f, p.id, 'interval')} text="上传投流(区间)" />
                              <UploadButton onUpload={(f) => uploadAd(f, p.id, 'cumulative')} text="上传投流(累计)" />
                              <Button size="small" onClick={() => { setAdModal({ platformId: p.id }); adForm.resetFields(); }}>手工录入</Button>
                              <Button size="small" onClick={() => { setProdNoAdOpen(p.id); setProdNoAdSelected([]); }}>产品级无投流</Button>
                              {noAd ? (
                                <Popconfirm title={`撤销 ${p.name} 本周期无投流？`} onConfirm={async () => {
                                  const rec = noAdRecords.find((n: any) => n.platformId === p.id && n.productId == null);
                                  if (rec) { await revokeShortCycleNoAd(rec.id); message.success('已撤销无投流'); loadUpload(); }
                                }}>
                                  <Button size="small" danger>撤销无投流</Button>
                                </Popconfirm>
                              ) : (
                                <Button size="small" onClick={() => confirmNoAd(p.id)}>确认无投流</Button>
                              )}
                            </Space>
                            {platAd.length > 0 && (
                              <Table size="small" style={{ marginTop: 8 }} pagination={false} rowKey="id" dataSource={platAd} columns={[
                                { title: '产品', dataIndex: 'productResolved', render: (v: any, r: any) => (r.voided === 1 ? <span style={{ color: '#bbb' }}>{v || r.productName || '待映射'}</span> : (v || r.productName || '待映射')) },
                                { title: '金额', dataIndex: 'amount', align: 'right', render: (v: number, r: any) => <span style={{ color: r.voided === 1 ? '#bbb' : undefined, textDecoration: r.voided === 1 ? 'line-through' : undefined }}>{fmtMoney(r.effectiveAmount ?? v)}</span> },
                                { title: '来源', dataIndex: 'source', width: 70, render: (v: string) => (v === 'file' ? '文件' : '手工') },
                                { title: '操作', width: 120, render: (_: any, r: any) => r.voided === 1 ? (
                                  <a onClick={async () => { await recoverShortCycleAd(r.id); message.success('已恢复'); loadUpload(); }}>恢复</a>
                                ) : (
                                  <Space size={4}>
                                    <a onClick={() => openAdCorrection(r)}>{r.source === 'file' ? '修正' : '编辑'}</a>
                                    <Popconfirm title="作废该投流？" onConfirm={async () => { await voidShortCycleAd(r.id); message.success('已作废'); loadUpload(); }}><a style={{ color: '#cf1322' }}>作废</a></Popconfirm>
                                    {r.source === 'manual' && <Popconfirm title="删除该手工投流（物理删除，不可恢复）？" onConfirm={async () => { await deleteShortCycleAd(r.id); message.success('已删除'); loadUpload(); }}><a style={{ color: '#cf1322' }}>删除</a></Popconfirm>}
                                  </Space>
                                ) },
                              ]} />
                            )}
                          </Card>
                        </Col>
                      );
                    })}
                  </Row>
                </Card>
                <Card title="物流费（平台级，文件上传 / 手工录入）" style={{ marginTop: 16 }}>
                  <Space wrap style={{ marginBottom: 8 }}>
                    <UploadButton onUpload={uploadLogistics} text="上传物流费文件" />
                    <Button size="small" onClick={() => { setLogisticsModal({}); logisticsForm.resetFields(); }}>手工录入</Button>
                  </Space>
                  {logisticsList.length > 0 && (
                    <Table
                      rowKey="id"
                      size="small"
                      dataSource={logisticsList}
                      pagination={false}
                      columns={[
                        { title: '平台', dataIndex: 'platformName', width: 90 },
                        { title: '金额', dataIndex: 'amount', align: 'right', width: 110, render: (v: number, r: any) => <span style={{ color: r.voided === 1 ? '#bbb' : undefined, textDecoration: r.voided === 1 ? 'line-through' : undefined }}>{fmtMoney(v)}</span> },
                        { title: '来源', dataIndex: 'source', width: 70, render: (v: string) => (v === 'file' ? '文件' : '手工') },
                        { title: '备注', dataIndex: 'note', ellipsis: true, render: (v: any) => v || '-' },
                        {
                          title: '操作', width: 160,
                          render: (_: any, r: any) => r.voided === 1 ? (
                            <a onClick={async () => { await recoverShortCycleLogistics(r.id); message.success('已恢复'); loadUpload(); }}>恢复</a>
                          ) : (
                            <Space size={4}>
                              {r.source === 'manual' && <a onClick={() => { setLogisticsModal(r); logisticsForm.setFieldsValue({ platformId: r.platformId, amount: r.amount, note: r.note }); }}>编辑</a>}
                              <Popconfirm title="作废该物流费？" onConfirm={async () => { await voidShortCycleLogistics(r.id); message.success('已作废'); loadUpload(); }}><a style={{ color: '#cf1322' }}>作废</a></Popconfirm>
                              {r.source === 'manual' && <Popconfirm title="删除该手工物流费（物理删除）？" onConfirm={async () => { await deleteShortCycleLogistics(r.id); message.success('已删除'); loadUpload(); }}><a style={{ color: '#cf1322' }}>删除</a></Popconfirm>}
                            </Space>
                          ),
                        },
                      ]}
                    />
                  )}
                </Card>
                <Card title="待映射投流（未归到标准产品）" style={{ marginTop: 16 }}>
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={adList.filter((a) => a.productId == null && a.status === 'confirmed')}
                    pagination={false}
                    columns={[
                      { title: '平台', dataIndex: 'platformName', width: 90 },
                      { title: '推广商品ID/名称', render: (_: any, r: any) => r.account || r.productName || '-' },
                      { title: '投流金额', dataIndex: 'amount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                      { title: '来源', dataIndex: 'source', width: 70, render: (v: string) => (v === 'file' ? '文件' : '手工') },
                      {
                        title: '映射到产品',
                        width: 260,
                        render: (_: any, r: any) => (
                          <Select
                            size="small"
                            placeholder="选择标准产品"
                            showSearch
                            optionFilterProp="label"
                            style={{ width: 180, marginRight: 8 }}
                            options={products.map((p) => ({ value: p.id, label: p.name }))}
                            onChange={async (pid) => { await mapShortCycleAd(r.id, pid); message.success('已映射'); loadUpload(); }}
                          />
                        ),
                      },
                      {
                        title: '操作',
                        width: 110,
                        render: (_: any, r: any) => (
                          <Space size={4}>
                            <a onClick={() => openAdCorrection(r)}>修正</a>
                            <Popconfirm title="作废该投流记录？" onConfirm={async () => { await voidShortCycleAd(r.id); message.success('已作废'); loadUpload(); }}>
                              <a style={{ color: '#cf1322' }}>作废</a>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                </Card>
                <Card title={`本周期订单明细/修正（${orderList.length} 条）`} style={{ marginTop: 16 }} extra={<Space><span>平台：</span><Select allowClear placeholder="全部" size="small" style={{ width: 120 }} value={orderPlatformFilter} onChange={(v) => setOrderPlatformFilter(v ?? null)} options={platforms.map((p) => ({ value: p.id, label: p.name }))} /></Space>}>
                  <p style={{ color: '#888' }}>聚水潭订单已按下单时间归入本周期。可修正金额/数量、作废/恢复；只影响短周期快报，不写回月度正式账。</p>
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={orderList.filter((o: any) => orderPlatformFilter == null || o.platformId === orderPlatformFilter)}
                    pagination={{ pageSize: 20 }}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      { title: '平台', dataIndex: 'platformName', width: 80 },
                      { title: '订单号', dataIndex: 'onlineOrderNo', width: 180 },
                      { title: '商品名', dataIndex: 'productName', ellipsis: true },
                      { title: '款号', dataIndex: 'sku', width: 100, render: (v: any) => v || '-' },
                      { title: '标准产品', dataIndex: 'stdProductName', width: 120, render: (v: any) => v || <Tag color="orange">未映射</Tag> },
                      { title: '数量', dataIndex: 'quantity', align: 'right', width: 70 },
                      { title: '买家实付', dataIndex: 'buyerPaid', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                      { title: '卖家实收', dataIndex: 'sellerReceived', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                      { title: '退款', dataIndex: 'orderRefundAmount', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
                      { title: '下单时间', dataIndex: 'orderTime', width: 110, render: (v: any) => (v ? String(v).slice(0, 10) : '-') },
                      { title: '状态', dataIndex: 'voided', width: 80, render: (v: number) => (v === 1 ? <Tag color="default">已作废</Tag> : <Tag color="green">生效</Tag>) },
                      { title: '操作', width: 120, render: (_: any, r: any) => r.voided === 1 ? (
                        <a onClick={async () => { await recoverShortCycleOrder(r.id); message.success('已恢复'); loadUpload(); }}>恢复</a>
                      ) : (
                        <Space size={4}>
                          <a onClick={() => { setOrderEdit(r); orderForm.setFieldsValue({ platformId: r.platformId ?? undefined, quantity: r.quantity, sellerReceived: r.sellerReceived, orderRefundAmount: r.orderRefundAmount }); }}>修正</a>
                          <Popconfirm title="作废该订单？" onConfirm={async () => { await voidShortCycleOrder(r.id); message.success('已作废'); loadUpload(); }}><a style={{ color: '#cf1322' }}>作废</a></Popconfirm>
                        </Space>
                      ) },
                    ]}
                  />
                </Card>
              </div>
            ),
          },
          {
            key: 'sku-analysis',
            label: '产品规格/SKU销量分析',
            children: <SkuAnalysisTab start={start} end={end} platforms={platforms} products={products} />,
          },
        ]}
      />

      <Modal title={`手工录入投流 · ${adModal ? pname(adModal.platformId) : ''} · ${start}~${end}`} open={!!adModal} onOk={submitAd} onCancel={() => setAdModal(null)}>
        <Form form={adForm} layout="vertical">
          <Form.Item name="productId" label="产品大类">
            <Select allowClear showSearch optionFilterProp="label" options={products.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="amount" label="投流金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`${logisticsModal?.id ? '编辑' : '手工录入'}物流费 · ${upStart}~${upEnd}`} open={!!logisticsModal} onOk={submitLogisticsManual} onCancel={() => setLogisticsModal(null)}>
        <Form form={logisticsForm} layout="vertical">
          <Form.Item name="platformId" label="平台" rules={[{ required: true, message: '请选择平台' }]}>
            <Select placeholder="选择平台" options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="amount" label="物流费金额" rules={[{ required: true, message: '请填写金额' }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注"><Input placeholder="可选" /></Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`投流上传核对 · ${adPreview ? pname(adPreview.platformId) : ''} · ${upStart}~${upEnd}`}
        open={!!adPreview}
        onOk={confirmAdUpload}
        onCancel={() => setAdPreview(null)}
        okText="确认入账"
        confirmLoading={adPreviewLoading}
        width={640}
      >
        {adPreview && (
          <div>
            {adPreview.duplicate && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={`该文件内容与批次 #${adPreview.duplicateBatchId} 相同，确认将不生成新批次。`} />}
            <Table
              size="small"
              pagination={false}
              dataSource={[
                { k: '文件名', v: adPreview.fileName },
                { k: '文件类型', v: adPreview.kind === 'cumulative' ? '累计快照（覆盖同周期旧快照）' : '区间明细（累加）' },
                { k: '原文件总金额', v: fmtMoney(adPreview.originalFileTotal) },
                { k: '识别总金额', v: fmtMoney(adPreview.recognizedTotal) },
                { k: '新增记录数', v: `${adPreview.newCount} 条（映射 ${adPreview.mapped}，待映射 ${adPreview.pending}）` },
                { k: '导入前系统有效投流', v: fmtMoney(adPreview.beforeTotal) },
                { k: '导入后系统有效投流', v: fmtMoney(adPreview.afterTotal) },
              ]}
              columns={[
                { title: '项目', dataIndex: 'k', width: 180 },
                { title: '值', dataIndex: 'v' },
              ]}
            />
            {adPreview.rows?.length > 0 && (
              <Table
                size="small"
                style={{ marginTop: 12 }}
                rowKey={(r: any, i: number) => `${i}`}
                dataSource={adPreview.rows}
                pagination={{ pageSize: 10 }}
                columns={[
                  { title: '推广商品ID/名称', dataIndex: 'productName', ellipsis: true },
                  { title: '账户', dataIndex: 'account', width: 100, render: (v: any) => v || '-' },
                  { title: '映射产品', dataIndex: 'productId', width: 110, render: (v: number) => (v ? products.find((p) => p.id === v)?.name ?? `#${v}` : <Tag>待映射</Tag>) },
                  { title: '金额', dataIndex: 'amount', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                ]}
              />
            )}
          </div>
        )}
      </Modal>

      <Modal title={`投流修正单 · ${adCorrection ? pname(adCorrection.platformId) : ''}`} open={!!adCorrection} onOk={submitAdCorrection} onCancel={() => setAdCorrection(null)}>
        <p style={{ color: '#888' }}>文件导入的原始记录只读，修正单调整产品归属/金额后，汇总按最新有效版本统计，原始记录不变。</p>
        <Form form={adCorrectionForm} layout="vertical">
          <Form.Item name="productId" label="产品大类">
            <Select allowClear showSearch optionFilterProp="label" options={products.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="amount" label="有效金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label="修正原因">
            <Input placeholder="如：归错产品 / 金额口径修正" />
          </Form.Item>
          <Form.Item name="note" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`订单修正 · ${orderEdit?.onlineOrderNo ?? ''}`} open={!!orderEdit} onOk={async () => { const v = await orderForm.validateFields(); await editShortCycleOrder(orderEdit.id, v); message.success('订单已修正（仅影响短周期，不回写月度账）'); setOrderEdit(null); loadUpload(); }} onCancel={() => setOrderEdit(null)}>
        <p style={{ color: '#888' }}>修正平台/数量/卖家实收/退款，只影响短周期快报，不改变月度正式账与聚水潭源表。</p>
        <Form form={orderForm} layout="vertical">
          <Form.Item name="platformId" label="平台归属"><Select allowClear placeholder="保持原平台" options={platforms.map((p) => ({ value: p.id, label: p.name }))} /></Form.Item>
          <Form.Item name="quantity" label="数量"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="sellerReceived" label="卖家实收"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="orderRefundAmount" label="退款金额"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`订单明细 · ${orderDrill?.productName ?? ''} · ${orderDrill?.platformName ?? ''}`} open={!!orderDrill} onCancel={() => setOrderDrill(null)} footer={null} width={1000}>
        <Table
          rowKey="id"
          size="small"
          dataSource={orderDrill?.orders ?? []}
          pagination={{ pageSize: 20 }}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: '订单号', dataIndex: 'onlineOrderNo', width: 180 },
            { title: '商品名', dataIndex: 'productName', ellipsis: true },
            { title: '标准产品', dataIndex: 'stdProductName', width: 120, render: (v: any) => v || <Tag color="orange">未映射</Tag> },
            { title: '数量', dataIndex: 'quantity', align: 'right', width: 70 },
            { title: '卖家实收', dataIndex: 'sellerReceived', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '退款', dataIndex: 'orderRefundAmount', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
            { title: '下单时间', dataIndex: 'orderTime', width: 110, render: (v: any) => (v ? String(v).slice(0, 10) : '-') },
          ]}
        />
      </Modal>

      <Modal
        title={`产品级确认无投流 · ${prodNoAdOpen ? pname(prodNoAdOpen) : ''} · ${start}~${end}`}
        open={prodNoAdOpen != null}
        onOk={submitProductNoAd}
        onCancel={() => setProdNoAdOpen(null)}
        width={560}
      >
        <p style={{ color: '#888' }}>勾选该平台本周期没有投流的产品，批量确认后这些产品投流显示为 0。已有投流金额的产品不要勾选。</p>
        <Table
          rowKey="id"
          size="small"
          dataSource={products}
          pagination={false}
          rowSelection={{ selectedRowKeys: prodNoAdSelected, onChange: (k) => setProdNoAdSelected(k as number[]) }}
          columns={[{ title: '产品大类', dataIndex: 'name' }]}
        />
      </Modal>

      <Modal title={`周期趋势 · ${trend?.name ?? ''}`} open={!!trend} onCancel={() => setTrend(null)} footer={null} width={720}>
        {trend && (
          <Chart
            height={320}
            option={{
              tooltip: { trigger: 'axis' },
              legend: { data: ['销量', '净销售额', '投流费'] },
              xAxis: { type: 'category', data: trend.points.map((p: any) => p.start.slice(5)) },
              yAxis: [
                { type: 'value', name: '销量' },
                { type: 'value', name: '金额(元)' },
              ],
              series: [
                { name: '销量', type: 'bar', data: trend.points.map((p: any) => p.quantity) },
                { name: '净销售额', type: 'line', yAxisIndex: 1, data: trend.points.map((p: any) => p.netRevenue) },
                { name: '投流费', type: 'line', yAxisIndex: 1, data: trend.points.map((p: any) => p.adCost) },
              ],
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function SkuAnalysisTab({ start, end, platforms, products }: { start: string; end: string; platforms: any[]; products: any[] }) {
  const [data, setData] = useState<any>(null);
  const [platformId, setPlatformId] = useState<number | undefined>();
  const [productId, setProductId] = useState<number | undefined>();
  const [onlyUnmapped, setOnlyUnmapped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [drill, setDrill] = useState<any>(null);
  const [orderRows, setOrderRows] = useState<any[]>([]);

  const load = () => {
    setLoading(true);
    getShortCycleSkuAnalysis(start, end, platformId, productId, onlyUnmapped)
      .then((d: any) => setData(d)).catch(() => setData(null)).finally(() => setLoading(false));
  };
  useEffect(load, [start, end, platformId, productId, onlyUnmapped]);

  // 递进层级：产品大类 → 规格/SKU（跨平台合并）→ 平台
  const productRows = (() => {
    const pmap = new Map<string, any>();
    for (const r of data?.rows ?? []) {
      const pkey = `${r.productId ?? 'null'}`;
      if (!pmap.has(pkey)) pmap.set(pkey, { productId: r.productId, productName: r.productName, specs: new Map<string, any>() });
      const p = pmap.get(pkey);
      const skey = `${r.skuId ?? 'null'}`;
      if (!p.specs.has(skey)) p.specs.set(skey, { skuId: r.skuId, skuCode: r.skuCode, specName: r.specName, conversionFactor: r.conversionFactor, mapped: r.mapped, platforms: [] });
      p.specs.get(skey).platforms.push(r);
    }
    return Array.from(pmap.values()).map((p: any) => {
      const specs = Array.from(p.specs.values()).map((s: any) => {
        const sum = (k: string) => s.platforms.reduce((a: number, x: any) => a + x[k], 0);
        const quantity = sum('quantity');
        const baseQuantity = sum('baseQuantity');
        const orderCount = sum('orderCount');
        const salesAmount = sum('salesAmount');
        const refundOrderCount = sum('refundOrderCount');
        return { ...s, quantity, baseQuantity, orderCount, salesAmount, refundOrderCount, refundRate: orderCount > 0 ? refundOrderCount / orderCount : 0 };
      }).sort((a: any, b: any) => b.salesAmount - a.salesAmount);
      const sum = (k: string) => specs.reduce((a: number, s: any) => a + s[k], 0);
      return {
        productId: p.productId,
        productName: p.productName,
        mapped: specs.every((s: any) => s.mapped),
        specs,
        quantity: sum('quantity'),
        baseQuantity: sum('baseQuantity'),
        orderCount: sum('orderCount'),
        salesAmount: sum('salesAmount'),
        refundOrderCount: sum('refundOrderCount'),
      };
    }).sort((a: any, b: any) => b.salesAmount - a.salesAmount);
  })();

  const openDrill = async (row: any) => {
    setDrill(row);
    setOrderRows([]);
    listShortCycleOrders(start, end, platformId, row.productId ?? undefined).then((d: any) => setOrderRows(d)).catch(() => setOrderRows([]));
  };

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <span>平台：</span>
        <Select allowClear placeholder="全部" style={{ width: 130 }} value={platformId} onChange={(v) => setPlatformId(v ?? undefined)} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
        <span>产品：</span>
        <Select allowClear showSearch optionFilterProp="label" placeholder="全部产品" style={{ width: 180 }} value={productId} onChange={(v) => setProductId(v ?? undefined)} options={products.map((p) => ({ value: p.id, label: p.name }))} />
        <Select value={onlyUnmapped ? 'unmapped' : 'all'} style={{ width: 130 }} onChange={(v) => setOnlyUnmapped(v === 'unmapped')} options={[{ value: 'all', label: '全部' }, { value: 'unmapped', label: '仅看待映射' }]} />
      </Space>

      {data && (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={12} md={4}><Card><Statistic title="总销售份数" value={data.summary.quantity} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="总基础单位销量" value={data.summary.baseQuantity} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="总订单数" value={data.summary.orderCount} /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="总销售额" value={data.summary.salesAmount} precision={2} prefix="¥" /></Card></Col>
          <Col xs={12} md={4}><Card><Statistic title="总退款订单数" value={data.summary.refundOrderCount} /></Card></Col>
        </Row>
      )}

      <Card size="small" title={`产品规格/SKU 销量（${start} ~ ${end}）`}>
        <Table
          rowKey={(r: any) => `${r.productId ?? 'null'}`}
          size="small"
          dataSource={productRows}
          loading={loading}
          pagination={false}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: '产品大类', dataIndex: 'productName', width: 170 },
            { title: '规格数', dataIndex: 'specs', width: 70, align: 'right', render: (v: any[]) => v.length },
            { title: '销售份数', dataIndex: 'quantity', align: 'right', width: 90 },
            { title: '基础单位销量', dataIndex: 'baseQuantity', align: 'right', width: 110 },
            { title: '去重订单数', dataIndex: 'orderCount', align: 'right', width: 95 },
            { title: '销售额', dataIndex: 'salesAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
            { title: '退款订单数', dataIndex: 'refundOrderCount', align: 'right', width: 95 },
            { title: '映射状态', dataIndex: 'mapped', width: 90, render: (v: boolean) => (v ? <Tag color="green">已映射</Tag> : <Tag color="orange">待映射</Tag>) },
          ]}
          expandable={{
            expandedRowRender: (p: any) => (
              <Table
                rowKey={(r: any) => `${r.skuId ?? 'null'}`}
                size="small"
                dataSource={p.specs}
                pagination={false}
                columns={[
                  { title: '规格', dataIndex: 'specName', width: 120 },
                  { title: 'SKU编码', dataIndex: 'skuCode', width: 120, render: (v: string) => v || '—' },
                  { title: '换算系数', dataIndex: 'conversionFactor', align: 'right', width: 85 },
                  { title: '销售份数', dataIndex: 'quantity', align: 'right', width: 90 },
                  { title: '基础单位销量', dataIndex: 'baseQuantity', align: 'right', width: 110 },
                  { title: '去重订单数', dataIndex: 'orderCount', align: 'right', width: 95 },
                  { title: '销售额', dataIndex: 'salesAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                  { title: '退款订单数', dataIndex: 'refundOrderCount', align: 'right', width: 95 },
                  { title: '退货率', dataIndex: 'refundRate', align: 'right', width: 80, render: (v: number) => fmtPercent(v) },
                  { title: '映射状态', dataIndex: 'mapped', width: 90, render: (v: boolean) => (v ? <Tag color="green">已映射</Tag> : <Tag color="orange">待映射</Tag>) },
                ]}
                expandable={{
                  expandedRowRender: (s: any) => (
                    <Table
                      rowKey={(r: any) => `${r.platformId ?? 'null'}`}
                      size="small"
                      dataSource={s.platforms}
                      pagination={false}
                      columns={[
                        { title: '平台', dataIndex: 'platformName', width: 100 },
                        { title: '销售份数', dataIndex: 'quantity', align: 'right', width: 90 },
                        { title: '基础单位销量', dataIndex: 'baseQuantity', align: 'right', width: 110 },
                        { title: '去重订单数', dataIndex: 'orderCount', align: 'right', width: 95 },
                        { title: '销售额', dataIndex: 'salesAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                        { title: '退款订单数', dataIndex: 'refundOrderCount', align: 'right', width: 95 },
                        { title: '退货率', dataIndex: 'refundRate', align: 'right', width: 80, render: (v: number) => fmtPercent(v) },
                      ]}
                    />
                  ),
                }}
              />
            ),
          }}
        />
      </Card>

      <Modal open={!!drill} title={`订单明细 · ${drill?.productName ?? ''} / ${drill?.specName ?? ''}`} footer={null} onCancel={() => setDrill(null)} width={900}>
        <Table
          rowKey="id"
          size="small"
          dataSource={orderRows}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: '订单号', dataIndex: 'onlineOrderNo', width: 170 },
            { title: '平台', dataIndex: 'platformName', width: 80 },
            { title: '商品名', dataIndex: 'productName', ellipsis: true },
            { title: 'SKU', dataIndex: 'sku', width: 130 },
            { title: '数量', dataIndex: 'quantity', align: 'right', width: 70 },
            { title: '卖家实收', dataIndex: 'sellerReceived', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '退款', dataIndex: 'orderRefundAmount', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
            { title: '下单时间', dataIndex: 'orderTime', width: 120 },
          ]}
        />
      </Modal>
    </div>
  );
}

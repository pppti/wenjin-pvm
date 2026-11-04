import { useEffect, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Table, Tag } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { getErpAudit, getReconciliationBridge, getReconciliationDiff, confirmReconciliationDiff, revokeReconciliationDiff, listReconciliations, listUploads, saveReconciliation, removeReconciliation, listFlows, getReconcileReminders } from '../api';
import { fmtMoney } from '../utils/format';

const FILE_ROLE_TEXT: Record<string, string> = {
  ERP_ORDER: '聚水潭 ERP 订单',
  PLATFORM_SETTLEMENT: '平台结算账单',
  AD_SPEND: '投流账单',
  WAREHOUSE_LOGISTICS: '云仓物流账单',
  OTHER_EXPENSE: '其他费用账单',
  UNKNOWN: '待确认文件',
};
const roleFromType = (t: string) => {
  if (!t) return '待确认';
  if (t === 'jst_order') return '聚水潭 ERP 订单';
  if (['pinduoduo', 'tmall', 'douyin', 'xiaohongshu', 'douyin_insurance'].includes(t)) return '平台结算账单';
  if (t === 'erp') return '云仓物流账单';
  return t;
};

const nowMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function Reconciliation() {
  const [month, setMonth] = useState(nowMonth());
  const [list, setList] = useState<any[]>([]);
  const [erpAudit, setErpAudit] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [source, setSource] = useState<'erp' | 'bill' | 'manual'>('erp');
  const [form] = Form.useForm();
  const [bridge, setBridge] = useState<any>(null);
  const [sources, setSources] = useState<{ platformId: number; name: string; rows: any[] } | null>(null);
  const [diffModal, setDiffModal] = useState<any>(null);
  const [diffReason, setDiffReason] = useState<string>('平台优惠券/补贴口径差异');
  const [diffNote, setDiffNote] = useState('');
  const [diffSelected, setDiffSelected] = useState<string[]>([]);
  const [diffShowAll, setDiffShowAll] = useState(false);
  const [reminders, setReminders] = useState<any>({ reminders: [], total: 0 });
  const [flows, setFlows] = useState<{ platformId: number; name: string; rows: any[] } | null>(null);

  const load = () => {
    setLoading(true);
    listReconciliations(month)
      .then((d: any) => setList(d))
      .catch(() => undefined)
      .finally(() => setLoading(false));
    getErpAudit(month)
      .then((d: any) => setErpAudit(d))
      .catch(() => undefined);
  };
  const loadReminders = () => {
    getReconcileReminders().then((d: any) => setReminders(d ?? { reminders: [], total: 0 })).catch(() => undefined);
  };
  // 跨期待办「去处理」：切到对应月份，直接打开该平台的跨期金额差异明细
  const openDiffFor = async (r: any) => {
    setMonth(r.month);
    setDiffShowAll(false);
    const d = await getReconciliationDiff(r.platformId, r.month);
    setDiffModal({ platformId: r.platformId, name: r.platformName, ...d });
  };
  useEffect(load, [month]);
  useEffect(loadReminders, []);

  const openEdit = (r: any) => {
    setEditing(r);
    setSource('erp');
    form.setFieldsValue({
      revenue: r.erpRevenue,
      refund: r.erpRefund,
      adjustReason: r.adjustReason ?? '',
    });
  };

  const applySource = (s: 'erp' | 'bill') => {
    setSource(s);
    form.setFieldsValue({
      revenue: s === 'erp' ? editing.erpRevenue : editing.billRevenue,
      refund: s === 'erp' ? editing.erpRefund : editing.billRefund,
      // 自动提供差异原因模板（用户可补充，不用自己猜测文字）
      adjustReason:
        s === 'bill'
          ? '按平台正式结算账单入账；聚水潭用于订单、产品及跨期辅助核验，跨期订单待下月账单继续核验。'
          : s === 'erp'
          ? '采用聚水潭 ERP 值入账。'
          : form.getFieldValue('adjustReason') ?? '',
    });
  };

  const submit = async () => {
    const v = await form.validateFields();
    const diff = editing.erpRevenue - editing.billRevenue;
    await saveReconciliation(editing.platformId, month, {
      revenue: v.revenue,
      refund: v.refund,
      adjustReason: v.adjustReason,
      adjustLog: {
        erpRevenue: editing.erpRevenue,
        erpRefund: editing.erpRefund,
        billRevenue: editing.billRevenue,
        billRefund: editing.billRefund,
        confirmedRevenue: v.revenue,
        confirmedRefund: v.refund,
        diff,
      },
    });
    message.success('已确认入账');
    setEditing(null);
    load();
  };

  const columns: any[] = [
    { title: '平台', dataIndex: 'name', fixed: 'left', width: 100 },
    { title: '聚水潭销售额', dataIndex: 'erpRevenue', align: 'right', width: 120, render: (v: number) => fmtMoney(v) },
    { title: '平台账单销售额', dataIndex: 'billRevenue', align: 'right', width: 130, render: (v: number) => fmtMoney(v) },
    {
      title: '销售差额',
      dataIndex: 'revenueDiff',
      align: 'right',
      width: 100,
      render: (v: number) => <span style={{ color: v === 0 ? '#389e0d' : '#cf1322' }}>{fmtMoney(v)}</span>,
    },
    { title: '聚水潭退款额', dataIndex: 'erpRefund', align: 'right', width: 120, render: (v: number) => fmtMoney(v) },
    { title: '平台账单退款额', dataIndex: 'billRefund', align: 'right', width: 130, render: (v: number) => fmtMoney(v) },
    {
      title: '退款差额',
      dataIndex: 'refundDiff',
      align: 'right',
      width: 100,
      render: (v: number) => <span style={{ color: v === 0 ? '#389e0d' : '#cf1322' }}>{fmtMoney(v)}</span>,
    },
    {
      title: '正式入账',
      dataIndex: 'status',
      width: 90,
      render: (v: string) => (v === 'confirmed' ? <Tag color="green">已确认</Tag> : <Tag color="orange">待入账</Tag>),
    },
    {
      title: '跨期核验',
      width: 140,
      render: (_: any, r: any) => {
        const s = r.crossPeriodStatus;
        const cp = r.crossPeriod;
        if (s === 'completed') return <Tag color="green">跨期核验完成</Tag>;
        if (s === 'diff_pending') return <Tag color="orange">有差异待确认{cp?.unconfirmedDiffCount ? `（${cp.unconfirmedDiffCount}）` : ''}</Tag>;
        if (s === 'ready') return <Tag color="geekblue">已可核验{cp?.unmatchedCount ? `（${cp.unmatchedCount} 单待处理）` : ''}</Tag>;
        if (s === 'exception') return <Tag color="red">异常</Tag>;
        return <span style={{ color: '#888' }}>待下月账单{cp?.crossPendingCount ? `（${cp.crossPendingCount} 单）` : ''}</span>;
      },
    },
    {
      title: '操作',
      width: 300,
      fixed: 'right',
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => openEdit(r)}>{r.status === 'confirmed' ? '修改' : '确认'}</a>
          {r.status === 'confirmed' && (
            <Popconfirm
              title="撤销确认？"
              description="该平台将回到「待入账」状态，不再计入总看板；原始流水不删除，可重新确认或查明细找问题。"
              onConfirm={async () => {
                await removeReconciliation(r.platformId, month);
                message.success('已撤销确认');
                load();
              }}
            >
              <a style={{ color: '#cf1322' }}>删除</a>
            </Popconfirm>
          )}
          <a onClick={async () => {
            const f: any = await listFlows(r.platformId, month);
            setFlows({ platformId: r.platformId, name: r.name, rows: f ?? [] });
          }}>明细</a>
          <a onClick={async () => setBridge(await getReconciliationBridge(r.platformId, month))}>逐单桥接</a>
          <a onClick={async () => {
            const ups: any = await listUploads({ month, pageSize: 100 });
            setSources({ platformId: r.platformId, name: r.name, rows: ups.list ?? ups.data ?? [] });
          }}>来源</a>
        </Space>
      ),
    },
  ];

  return (
    <div>
      {reminders.reminders?.length > 0 && (
        <Card size="small" title={`跨期核验待办（${reminders.total}）`} style={{ marginBottom: 16 }}>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {reminders.reminders.map((r: any, i: number) => (
              <li key={i} style={{ color: r.level === 'error' ? '#cf1322' : r.level === 'warning' ? '#d46b08' : r.level === 'success' ? '#389e0d' : '#888', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>{r.text}</span>
                <a onClick={() => openDiffFor(r)}>去处理 →</a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card
        title="销售对账确认（平台账单 vs 聚水潭 ERP）"
        extra={
          <DatePicker
            picker="month"
            value={dayjs(month)}
            allowClear={false}
            onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
          />
        }
      >
        <p style={{ color: '#888' }}>
          每个平台按月核对销售金额与退款金额。默认要求差额为 0；有合理差异时请确认采用 ERP 值、平台值或录入调整值，并填写原因。
          未完成确认的平台不进入总看板、平台利润和月度产品贡献。
        </p>
        <Table
          rowKey="platformId"
          columns={columns}
          dataSource={list}
          loading={loading}
          pagination={false}
          size="middle"
          scroll={{ x: 'max-content' }}
        />
      </Card>

      <Card title="聚水潭销售额组成明细（解释 ERP 与源表的差额）" style={{ marginTop: 16 }}>
        <p style={{ color: '#888' }}>
          源表「卖家实收合计」与系统「纳入统计」的差额 = 排除的异常行 + 线下/未匹配平台 + 卖家实收为 0 时回退买家实付的补差。逐单明细请到「数据上传 → 异常订单」及 SKU 映射页核对。
        </p>
        <Table
          rowKey="platformId"
          size="small"
          dataSource={erpAudit}
          pagination={false}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: '平台', dataIndex: 'name', width: 100 },
            { title: '源表卖家实收合计', dataIndex: 'sourceReceived', align: 'right', width: 140, render: (v: number) => fmtMoney(v) },
            { title: '系统纳入统计', dataIndex: 'includedIncome', align: 'right', width: 130, render: (v: number) => fmtMoney(v) },
            { title: '排除异常行', dataIndex: 'excludedAnomaly', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
            { title: '排除线下', dataIndex: 'excludedOffline', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '实收为0回退买家实付', dataIndex: 'fallbackBuyerPaid', align: 'right', width: 150, render: (v: number) => fmtMoney(v) },
            { title: '差额', dataIndex: 'diff', align: 'right', width: 110, render: (v: number) => <span style={{ color: v === 0 ? '#389e0d' : '#cf1322' }}>{fmtMoney(v)}</span> },
          ]}
        />
      </Card>

      <Modal title={`逐单桥接 · ${month}（ERP 下单月 vs 平台账单资金月）`} open={!!bridge} onCancel={() => setBridge(null)} footer={null} width={680}>
        {bridge && (
          <>
            <Table
              size="small"
              pagination={false}
              dataSource={[
                { label: 'ERP 本月订单卖家实收（去重）', value: bridge.erpTotal, type: 'money', note: `${bridge.erpInternalCount} 内部订单 / ${bridge.erpExternalCount} 唯一外部订单` },
                { label: '　本月订单且本月已结算', value: bridge.matchedAmount, type: 'money', note: `${bridge.matchedCount} 单，与平台商品销售逐单一致` },
                { label: '　本月订单尚未结算（跨期）', value: bridge.erpUnsettled, type: 'money', note: `${bridge.erpUnsettledCount} 内部订单 / ${bridge.erpUnsettledExternalCount} 唯一外部订单` },
                { label: '　内外订单号数量净差', value: bridge.externalInternalDiff ?? bridge.mergedExpandDiff, type: 'count', note: `唯一外部订单 − ERP 内部订单 = ${bridge.externalInternalDiff ?? bridge.mergedExpandDiff > 0 ? '+' : ''}${bridge.externalInternalDiff ?? bridge.mergedExpandDiff}（负数=多笔内部记录归并到较少唯一外部订单号）` },
                { label: '　重复订单号剔除', value: bridge.dedupRemovedCount, type: 'count', note: `剔除 ${bridge.dedupRemovedCount} 个重复订单号引用（清洗审计，非删除真实订单）` },
                bridge.nextMonthBillExists
                  ? { label: '　下月已结算唯一外部订单（核验）', value: bridge.crossSettledCount, type: 'count', note: `${bridge.crossSettledCount} 单，仍未结算 ${bridge.crossUnsettledCount}，无法匹配 ${bridge.crossUnmatchedCount}${bridge.crossUnsettledCount === 0 && bridge.crossUnmatchedCount === 0 ? '，订单匹配完成' : ''}` }
                  : { label: '　待下月平台账单核验', value: bridge.crossPendingCount ?? bridge.erpUnsettledExternalCount, type: 'count', note: `尚未上传下月账单，待核验 ${bridge.crossPendingCount ?? bridge.erpUnsettledExternalCount} 单` },
                bridge.nextMonthBillExists && {
                  label: '　跨期 ERP 卖家实收金额', value: bridge.erpUnsettled, type: 'money', note: `${bridge.erpUnsettledExternalCount} 个唯一外部订单合计`,
                },
                bridge.nextMonthBillExists && {
                  label: '　下月匹配结算金额', value: bridge.crossSettledAmount, type: 'money', note: '下月平台账单商品销售收入合计',
                },
                bridge.nextMonthBillExists && {
                  label: '　金额差异', value: bridge.crossAmountDiff, type: 'money', note: `ERP 实收 − 下月结算 = ${fmtMoney(bridge.crossAmountDiff ?? 0)}${Math.abs(bridge.crossAmountDiff ?? 0) < 0.01 ? '，金额一致' : '，待确认（可能是优惠券/补贴/退款/调账差异）'}`,
                },
                { label: '以前月份订单本月结算（跨期）', value: bridge.billPrevious, type: 'money', note: `${bridge.billPreviousCount} 单` },
                { label: '平台本月商品销售入账', value: bridge.billGoodsRevenue, type: 'money', strong: true, note: '= 本月已结算 + 以前月份结算' },
                { label: '平台费用返还及其他收入', value: bridge.feeReturn, type: 'money', note: '技术服务费返还/申诉补回等' },
                { label: '平台本月全部收入', value: bridge.billTotal, type: 'money', strong: true },
              ]}
              columns={[
                { title: '项目', dataIndex: 'label' },
                { title: '说明', dataIndex: 'note', render: (v: any) => <span style={{ color: '#888' }}>{v}</span> },
                { title: '金额/数量', dataIndex: 'value', align: 'right', width: 140, render: (v: number, r: any) => <span style={{ fontWeight: r.strong ? 600 : 'normal' }}>{r.type === 'money' ? fmtMoney(v) : v}</span> },
              ]}
            />
            {bridge.nextMonthBillExists && Math.abs(bridge.crossAmountDiff ?? 0) >= 0.01 && (
              <div style={{ marginTop: 12, textAlign: 'right' }}>
                <Button size="small" type="primary" onClick={async () => {
                  setDiffModal({ platformId: bridge.platformId, name: '' });
                  setDiffShowAll(false);
                  const d = await getReconciliationDiff(bridge.platformId, month);
                  setDiffModal({ platformId: bridge.platformId, name: '', ...d });
                }}>查看差异明细</Button>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal title={`金额来源 · ${sources?.name ?? ''} ${month}`} open={!!sources} onCancel={() => setSources(null)} footer={null} width={760}>
        {sources && (
          <Table
            rowKey="id"
            size="small"
            dataSource={sources.rows.filter((u: any) => u.platformId == null || u.platformId === sources.platformId)}
            pagination={false}
            columns={[
              { title: '批次', dataIndex: 'id', width: 60 },
              { title: '原始文件名', dataIndex: 'fileName', ellipsis: true },
              { title: '文件角色', width: 140, render: (_: any, u: any) => <Tag color="blue">{roleFromType(u.detectedType)}</Tag> },
              { title: '平台', dataIndex: 'platformId', width: 90, render: (v: any) => (v ? `#${v}` : '自动识别') },
              { title: '月份', dataIndex: 'month', width: 80 },
              { title: '状态', dataIndex: 'status', width: 80, render: (v: string) => (v === 'success' ? <Tag color="green">已生效</Tag> : <Tag color="orange">{v}</Tag>) },
            ]}
          />
        )}
      </Modal>

      <Modal title={`流水明细 · ${flows?.name ?? ''} ${month}（共 ${flows?.rows.length ?? 0} 笔，用于追溯金额来源、找问题）`} open={!!flows} onCancel={() => setFlows(null)} footer={null} width={980}>
        {flows && (
          <Table
            rowKey="id"
            size="small"
            dataSource={flows.rows}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            scroll={{ x: 'max-content', y: 480 }}
            columns={[
              { title: '类目', dataIndex: 'categoryL2', width: 170, render: (v: string, r: any) => v || r.categoryL1 || '—' },
              { title: '方向', dataIndex: 'direction', width: 70, render: (v: string) => (v === 'income' ? <Tag color="green">收入</Tag> : <Tag color="red">支出</Tag>) },
              { title: '金额', dataIndex: 'stdAmount', align: 'right', width: 110, render: (v: number) => <span style={{ color: v >= 0 ? '#389e0d' : '#cf1322' }}>{fmtMoney(v)}</span> },
              { title: '原始类型', dataIndex: 'rawType', width: 140, ellipsis: true },
              { title: '描述/备注', dataIndex: 'description', width: 240, ellipsis: true, render: (v: string, r: any) => v || r.remark || '—' },
              { title: '订单号', dataIndex: 'orderNo', width: 160, ellipsis: true },
              { title: '来源文件', dataIndex: 'sourceFileName', width: 200, ellipsis: true },
            ]}
          />
        )}
      </Modal>

      <Modal title={`确认入账 · ${editing?.name ?? ''} ${month}`} open={!!editing} onOk={submit} onCancel={() => setEditing(null)} width={560}>
        <div style={{ marginBottom: 12 }}>
          <Space wrap>
            <Button size="small" type={source === 'erp' ? 'primary' : 'default'} onClick={() => applySource('erp')}>
              采用聚水潭值
            </Button>
            <Button size="small" type={source === 'bill' ? 'primary' : 'default'} onClick={() => applySource('bill')}>
              采用平台账单值
            </Button>
          </Space>
          <div style={{ color: '#888', marginTop: 8 }}>
            聚水潭：销售 {fmtMoney(editing?.erpRevenue)} / 退款 {fmtMoney(editing?.erpRefund)}；平台账单：销售 {fmtMoney(editing?.billRevenue)} / 退款 {fmtMoney(editing?.billRefund)}。
          </div>
        </div>
        <Form form={form} layout="vertical">
          <Form.Item name="revenue" label="正式销售金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="refund" label="正式退款金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="adjustReason" label="差异原因（差额不为 0 时必填）">
            <Input.TextArea rows={2} placeholder="如：跨月退款、结算周期、订单状态差异" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`跨期金额差异明细 · ${diffModal?.name ?? ''} ${month}（差额合计 ${fmtMoney(diffModal?.totalDiff ?? 0)}）`}
        open={!!diffModal}
        onCancel={() => setDiffModal(null)}
        footer={null}
        width={900}
      >
        {diffModal && (
          <>
            <div style={{ marginBottom: 12, color: '#888' }}>
              逐单差异 = ERP 卖家实收 − 下月平台商品结算。差额合计 {fmtMoney(diffModal.totalDiff)}，共 {diffModal.totalCount} 笔
              {diffModal.totalCount > 0 && `，已确认 ${diffModal.confirmedCount} / 未确认 ${diffModal.unconfirmedCount}`}。
              确认差异只表示接受并解释口径，不修改 ERP/平台原始金额。
            </div>
            <Space style={{ marginBottom: 12 }} wrap>
              <span>差异原因：</span>
              <Select style={{ width: 240 }} value={diffReason} onChange={setDiffReason} options={[
                '平台优惠券/补贴口径差异',
                '退款跨期',
                '平台调账',
                'ERP 卖家实收口径差异',
                '拆单/合并单金额归并差异',
                '其他（必须填写备注）',
              ].map((r) => ({ value: r, label: r }))} />
              <Input placeholder="备注（选「其他」时必填）" style={{ width: 200 }} value={diffNote} onChange={(e) => setDiffNote(e.target.value)} />
              <Button size="small" type="primary" disabled={!diffSelected.length} onClick={async () => {
                if (diffReason.startsWith('其他') && !diffNote.trim()) { message.warning('选择「其他」必须填写备注'); return; }
                await confirmReconciliationDiff(diffModal.platformId, month, { externalOrderNos: diffSelected, reason: diffReason, note: diffNote });
                message.success(`已确认 ${diffSelected.length} 笔差异`);
                setDiffSelected([]);
                const d = await getReconciliationDiff(diffModal.platformId, month, diffShowAll);
                setDiffModal({ ...diffModal, ...d });
              }}>确认所选</Button>
              <Button size="small" onClick={async () => {
                setDiffShowAll(!diffShowAll);
                const d = await getReconciliationDiff(diffModal.platformId, month, !diffShowAll);
                setDiffModal({ ...diffModal, ...d });
              }}>{diffShowAll ? '只看有差异' : '查看全部 219 单'}</Button>
            </Space>
            <Table
              rowKey="externalOrderNo"
              size="small"
              dataSource={diffModal.items}
              pagination={{ pageSize: 20 }}
              rowSelection={{ selectedRowKeys: diffSelected, onChange: (k) => setDiffSelected(k as string[]) }}
              scroll={{ x: 'max-content' }}
              columns={[
                { title: '外部订单号', dataIndex: 'externalOrderNo', width: 200 },
                { title: 'ERP 内部订单号', dataIndex: 'internalOrderNos', width: 200, render: (v: string[]) => (v ?? []).join('、') },
                { title: 'ERP 卖家实收', dataIndex: 'erpAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                { title: '平台商品结算', dataIndex: 'billAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                { title: '差额', dataIndex: 'diff', align: 'right', width: 100, render: (v: number) => <span style={{ color: Math.abs(v) < 0.01 ? '#389e0d' : '#cf1322' }}>{fmtMoney(v)}</span> },
                { title: '状态', width: 110, render: (_: any, r: any) => r.confirmed ? <Tag color="green">已确认</Tag> : <Tag color="orange">待确认</Tag> },
                { title: '确认原因', dataIndex: 'reason', width: 180, render: (v: any, r: any) => v || (r.confirmed ? '-' : '') },
                { title: '操作', width: 80, render: (_: any, r: any) => r.confirmed ? (
                  <a style={{ color: '#cf1322' }} onClick={async () => { await revokeReconciliationDiff(diffModal.platformId, month, r.externalOrderNo); message.success('已撤销确认'); const d = await getReconciliationDiff(diffModal.platformId, month, diffShowAll); setDiffModal({ ...diffModal, ...d }); }}>撤销</a>
                ) : null },
              ]}
            />
          </>
        )}
      </Modal>
    </div>
  );
}

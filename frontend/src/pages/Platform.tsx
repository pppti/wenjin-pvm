import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Col, DatePicker, Drawer, Form, InputNumber, Modal, message, Row, Space, Statistic, Table, Tag, Tooltip,
} from 'antd';
import { useParams } from 'react-router-dom';
import dayjs, { Dayjs } from 'dayjs';
import { getPlatformDetail, getReconciliation, listFlows, manualEditPlatformData, listDouyinInsurance } from '../api';
import { fmtMoney, fmtPercent } from '../utils/format';
import Chart from '../components/Chart';
import AlertTag from '../components/AlertTag';

const CATEGORY_TEXT: Record<string, string> = {
  revenue: '销售收入',
  refund: '退款',
  ad: '投流',
  logistics: '物流',
  other: '其他费用',
  withdrawal: '提现',
};

const nowMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** 通用流水列（含金额追溯：来源文件/Sheet/行号/规则版本） */
const FLOW_COLUMNS: any[] = [
  { title: '发生时间', dataIndex: 'occurTime', width: 140, render: (v: any) => (v ? String(v).slice(0, 16) : '-') },
  { title: '订单号', dataIndex: 'orderNo', width: 150, render: (v: any) => v || '-' },
  { title: '业务单号', dataIndex: 'flowNo', width: 170, render: (v: any) => v || '-' },
  { title: '方向', dataIndex: 'direction', width: 70, render: (v: string) => (v === 'income' ? <Tag color="green">收入</Tag> : <Tag color="red">支出</Tag>) },
  { title: '金额', dataIndex: 'stdAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
  { title: '原始账务类型', dataIndex: 'rawType', width: 140, render: (v: any) => v || '-' },
  { title: '二级类目', dataIndex: 'categoryL2', width: 140, render: (v: any) => (v ? <Tag>{v}</Tag> : '-') },
  { title: '备注/描述', dataIndex: 'remark', ellipsis: true, render: (v: any, r: any) => v || r.description || '-' },
  { title: '来源文件', dataIndex: 'sourceFileName', width: 180, ellipsis: true, render: (v: any, r: any) => v || (r.batchId ? `批次 #${r.batchId}` : '手动录入') },
  { title: 'Sheet', dataIndex: 'sourceSheet', width: 90, render: (v: any) => v || '-' },
  { title: '行号', dataIndex: 'sourceRowNo', width: 60, align: 'right', render: (v: any) => v ?? '-' },
  { title: '规则版本', dataIndex: 'ruleVersion', width: 80, align: 'right', render: (v: any) => (v != null ? `v${v}` : '-') },
];

export default function Platform() {
  const { id } = useParams();
  const [month, setMonth] = useState(nowMonth());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm] = Form.useForm();
  const [flows, setFlows] = useState<any[]>([]);
  const [recon, setRecon] = useState<any>(null);
  const [drawer, setDrawer] = useState<{ open: boolean; type: string | null; title: string }>({
    open: false,
    type: null,
    title: '',
  });
  const [l2Filter, setL2Filter] = useState<string | null>(null);
  const [insurance, setInsurance] = useState<any>(null);
  const [insuranceOpen, setInsuranceOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getPlatformDetail(Number(id), month)
      .then((d) => setData(d as any))
      .catch(() => undefined)
      .finally(() => setLoading(false));
    listFlows(Number(id), month)
      .then((d: any) => setFlows(d))
      .catch(() => undefined);
    getReconciliation(Number(id), month)
      .then((d: any) => setRecon(d))
      .catch(() => undefined);
  }, [id, month, refresh]);

  const cur = data?.current;

  const openDrawer = (type: string, title: string) => {
    setL2Filter(null);
    setDrawer({ open: true, type, title });
  };

  const openEdit = () => {
    if (!cur) return;
    editForm.setFieldsValue({
      revenue: cur.revenue,
      refund: cur.refund,
      orders: cur.orders,
      adCost: cur.adCost,
      logisticsCost: cur.logisticsCost,
      otherCost: cur.otherCost,
      withdrawal: cur.withdrawal,
    });
    setEditOpen(true);
  };

  const saveEdit = async () => {
    const v = await editForm.validateFields();
    await manualEditPlatformData(Number(id), { ...v, month });
    message.success('数据已保存');
    setEditOpen(false);
    setRefresh((r) => r + 1);
  };

  const trend = data?.trend ?? [];
  const trendOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['净销售额', '销售毛利', '贡献毛利', '净利润'] },
    grid: { left: 70, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: trend.map((t: any) => t.month) },
    yAxis: { type: 'value' },
    series: [
      { name: '净销售额', type: 'line', smooth: true, data: trend.map((t: any) => t.netRevenue) },
      { name: '销售毛利', type: 'line', smooth: true, data: trend.map((t: any) => t.salesGross) },
      { name: '贡献毛利', type: 'line', smooth: true, data: trend.map((t: any) => t.contribution) },
      { name: '净利润', type: 'line', smooth: true, data: trend.map((t: any) => t.netProfit) },
    ],
  };

  // 按 L1 过滤流水
  const flowsByL1 = (l1: string) => flows.filter((f) => f.categoryL1 === l1);
  // 任意一级类目的二级类目分组（金额按绝对值、笔数）
  const summaryByL1 = useMemo(() => {
    const fn = (l1: string) => {
      const map = new Map<string, { count: number; amount: number }>();
      for (const f of flowsByL1(l1)) {
        const key = f.categoryL2 || '未分类';
        const g = map.get(key) ?? { count: 0, amount: 0 };
        g.count += 1;
        g.amount += Math.abs(f.stdAmount || 0);
        map.set(key, g);
      }
      return Array.from(map.entries()).map(([name, v]) => ({ name, ...v }));
    };
    return fn;
  }, [flows]);
  // 其他费用的二级类目分组
  const otherGroups = useMemo(() => {
    const map = new Map<string, { count: number; expense: number; refund: number }>();
    for (const f of flowsByL1('other')) {
      const key = f.categoryL2 || '待确认费用';
      const g = map.get(key) ?? { count: 0, expense: 0, refund: 0 };
      g.count += 1;
      const a = f.stdAmount || 0;
      if (a < 0) g.expense += Math.abs(a);
      else g.refund += a;
      map.set(key, g);
    }
    return Array.from(map.entries()).map(([name, v]) => ({ name, ...v, net: v.expense - v.refund }));
  }, [flows]);

  const renderFlowTable = (l1?: string, l2?: string | null) => {
    let list = flows;
    if (l1) list = list.filter((f) => f.categoryL1 === l1);
    if (l2) list = list.filter((f) => (f.categoryL2 || '待确认费用') === l2);
    return <Table rowKey="id" columns={FLOW_COLUMNS} dataSource={list} pagination={{ pageSize: 20 }} size="small" scroll={{ x: 'max-content' }} />;
  };

  const renderDrawerBody = () => {
    const t = drawer.type;
    if (!t) return null;

    if (t === 'productCost') {
      const details = cur?.productCostDetails ?? [];
      return (
        <div>
          <p style={{ color: '#888' }}>
            当月商品成本 = Σ（基础件数 × 单位总成本），套装 SKU 已按基础件数拆分。
          </p>
          {cur?.missingCostSkus?.length > 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={`以下 SKU 缺少成本，该部分利润显示未计算：${cur.missingCostSkus.join('、')}`}
            />
          )}
          <Table
            rowKey={(r: any) => `${r.baseSku}_${r.productName}`}
            dataSource={details}
            pagination={{ pageSize: 20 }}
            size="small"
            columns={[
              { title: '基础SKU', dataIndex: 'baseSku', render: (v: any) => v || '-' },
              { title: '产品名称', dataIndex: 'productName', render: (v: any) => v || '-' },
              { title: '基础件数', dataIndex: 'quantity', align: 'right' },
              { title: '订单数', dataIndex: 'orderCount', align: 'right' },
              {
                title: '单位总成本',
                dataIndex: 'unitCost',
                align: 'right',
                render: (v: number | null) => (v != null ? fmtMoney(v) : <Tag color="orange">缺少成本</Tag>),
              },
              { title: '当月成本合计', dataIndex: 'totalCost', align: 'right', render: (v: number) => fmtMoney(v) },
            ]}
          />
        </div>
      );
    }

    if (t === 'salaryCost') {
      const details = cur?.salaryDetails ?? [];
      return (
        <div>
          <p style={{ color: '#888' }}>工资分摊到本平台的人员组成（来源：工资管理）。</p>
          <Table
            rowKey={(r, i) => String(i)}
            dataSource={details}
            pagination={false}
            size="small"
            columns={[
              { title: '人员', dataIndex: 'employeeName' },
              { title: '工号', dataIndex: 'employeeNo', render: (v: any) => v || '-' },
              { title: '分摊金额', dataIndex: 'amount', align: 'right', render: (v: number) => fmtMoney(v) },
              { title: '比例', dataIndex: 'ratio', render: (v: number) => (v != null ? fmtPercent(v) : '-') },
              { title: '方法', dataIndex: 'method', render: (v: string) => ({ direct: '直接指定', manual: '手动比例', sales_ratio: '按销售额', profit_ratio: '按利润', even: '均摊' } as any)[v] || v },
            ]}
          />
        </div>
      );
    }

    if (t === 'otherCost') {
      if (l2Filter == null) {
        return (
          <div>
            <p style={{ color: '#888' }}>点击二级类目查看流水；费用返还/冲正按正负方向单独列出，净额 = 支出 − 返还。</p>
            <Table
              rowKey="name"
              dataSource={otherGroups}
              pagination={false}
              size="small"
              onRow={(r) => ({ style: { cursor: 'pointer' }, onClick: () => setL2Filter(r.name) })}
              columns={[
                { title: '二级类目', dataIndex: 'name' },
                { title: '笔数', dataIndex: 'count', align: 'right' },
                { title: '支出', dataIndex: 'expense', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '返还/冲正', dataIndex: 'refund', align: 'right', render: (v: number) => (v > 0 ? fmtMoney(v) : '-') },
                { title: '净额', dataIndex: 'net', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '', render: () => <a>查看流水 →</a> },
              ]}
            />
          </div>
        );
      }
      return (
        <div>
          <Button size="small" style={{ marginBottom: 12 }} onClick={() => setL2Filter(null)}>
            ← 返回二级类目
          </Button>
          <div style={{ marginBottom: 8 }}>二级类目：<Tag>{l2Filter}</Tag></div>
          {renderFlowTable('other', l2Filter)}
        </div>
      );
    }

    if (t === 'totalExpense') {
      const rows = [
        { label: '商品成本', value: cur?.productCost },
        { label: '投流费用', value: cur?.adCost },
        { label: '物流费用', value: cur?.logisticsCost },
        { label: '其他费用', value: cur?.otherCost },
        { label: '工资分摊', value: cur?.salaryCost },
        { label: '= 经营总支出', value: cur?.totalExpense, strong: true },
      ];
      return (
        <div>
          <p style={{ color: '#888' }}>
            经营总支出 = 商品成本 + 投流费用 + 物流费用 + 其他费用 + 工资分摊（退款已从净销售额抵减，提现/转账等资金划转不计入；平台服务费、佣金、公益捐赠等都在「其他费用」下钻中查看）。
          </p>
          <Table
            rowKey="label"
            dataSource={rows}
            pagination={false}
            size="small"
            columns={[
              { title: '项目', dataIndex: 'label' },
              { title: '金额', dataIndex: 'value', align: 'right', render: (v: number, r: any) => <span style={{ fontWeight: r.strong ? 600 : 'normal' }}>{fmtMoney(v)}</span> },
            ]}
          />
        </div>
      );
    }

    if (t === 'salesGross' || t === 'contribution' || t === 'netProfit') {
      const formulaRows =
        t === 'salesGross'
          ? [
              { label: '净销售额', value: cur?.netRevenue },
              { label: '减：商品成本', value: -cur?.productCost },
              { label: '= 销售毛利', value: cur?.salesGross, strong: true },
            ]
          : t === 'contribution'
          ? [
              { label: '销售毛利', value: cur?.salesGross },
              { label: '减：投流费用', value: -cur?.adCost },
              { label: '减：物流及操作费', value: -cur?.logisticsCost },
              { label: '减：其他费用', value: -cur?.otherCost },
              { label: '= 贡献毛利', value: cur?.contribution, strong: true },
            ]
          : [
              { label: '贡献毛利', value: cur?.contribution },
              { label: '减：工资分摊', value: -cur?.salaryCost },
              { label: '= 净利润', value: cur?.netProfit, strong: true },
            ];
      return (
        <Table
          rowKey="label"
          dataSource={formulaRows}
          pagination={false}
          size="small"
          columns={[
            { title: '项目', dataIndex: 'label' },
            {
              title: '金额',
              dataIndex: 'value',
              align: 'right',
              render: (v: number, r: any) => (
                <span style={{ fontWeight: r.strong ? 600 : 'normal' }}>{fmtMoney(v)}</span>
              ),
            },
          ]}
        />
      );
    }

    // 收入/退款/净销售额/投流/物流/提现 → 对应流水
    const l1Map: Record<string, string> = {
      revenue: 'revenue',
      refund: 'refund',
      netRevenue: 'revenue',
      adCost: 'ad',
      logisticsCost: 'logistics',
      withdrawal: 'withdrawal',
    };
    // 收入/退款：先显示二级类目汇总，再下钻到原始流水
    if (t === 'revenue' || t === 'refund') {
      if (l2Filter == null) {
        const groups = summaryByL1(t);
        return (
          <div>
            <p style={{ color: '#888' }}>
              {t === 'revenue' ? '销售收入' : '退款'}合计{' '}
              {fmtMoney(t === 'revenue' ? cur?.revenue : cur?.refund)}，点击二级类目查看原始流水。
            </p>
            <Table
              rowKey="name"
              dataSource={groups}
              pagination={false}
              size="small"
              onRow={(r) => ({ style: { cursor: 'pointer' }, onClick: () => setL2Filter(r.name) })}
              columns={[
                { title: '二级类目', dataIndex: 'name' },
                { title: '笔数', dataIndex: 'count', align: 'right', width: 100 },
                { title: '金额', dataIndex: 'amount', align: 'right', width: 140, render: (v: number) => fmtMoney(v) },
                { title: '', render: () => <a>查看流水 →</a> },
              ]}
            />
          </div>
        );
      }
      return (
        <div>
          <Button size="small" style={{ marginBottom: 12 }} onClick={() => setL2Filter(null)}>
            ← 返回二级类目
          </Button>
          <div style={{ marginBottom: 8 }}>二级类目：<Tag>{l2Filter}</Tag></div>
          {renderFlowTable(t, l2Filter)}
        </div>
      );
    }
    if (t === 'netRevenue') {
      return (
        <div>
          <p style={{ color: '#888' }}>
            净销售额 = 销售收入合计 - 退款合计 = {fmtMoney(cur?.revenue)} - {fmtMoney(cur?.refund)} ={' '}
            {fmtMoney(cur?.netRevenue)}（收入含商品销售收入、平台补贴/优惠券收入、平台费用返还、申诉补回）
          </p>
          {renderFlowTable('revenue')}
          {flowsByL1('refund').length > 0 && (
            <>
              <div style={{ margin: '12px 0 8px', fontWeight: 600 }}>退款流水</div>
              {renderFlowTable('refund')}
            </>
          )}
        </div>
      );
    }
    if (t === 'logisticsCost') {
      const flowLogistics = cur?.flowLogistics ?? 0;
      const platformBillLogistics = cur?.platformBillLogistics ?? 0;
      const manualRechargeFee = cur?.manualRechargeFee ?? 0;
      const manualAdjustLogistics = cur?.manualAdjustLogistics ?? 0;
      const cloudExpressFee = cur?.cloudExpressFee ?? 0;
      const cloudOperationFee = cur?.cloudOperationFee ?? 0;
      const cloudInterceptFee = cur?.cloudInterceptFee ?? 0;
      const rows = [
        // 平台账单物流扣费 = 来源为平台结算账单的物流流水（batch_id 非空），与手工充值完全分离
        { label: '平台账单物流扣费', value: platformBillLogistics, hideIfZero: true },
        { label: '云仓快递费', value: cloudExpressFee, hideIfZero: true },
        { label: '云仓操作费', value: cloudOperationFee, hideIfZero: true },
        { label: '拦截入库分摊', value: cloudInterceptFee, hideIfZero: true },
        { label: '手工充值/起件费', value: manualRechargeFee, hideIfZero: true },
        { label: '其他物流调整', value: manualAdjustLogistics, hideIfZero: true },
        { label: '= 物流费用合计', value: cur?.logisticsCost, strong: true },
      ].filter((r) => !(r.hideIfZero && !r.value));
      return (
        <div>
          <p style={{ color: '#888' }}>
            物流费用 = 平台账单物流扣费 + 云仓快递费 + 云仓操作费 + 拦截入库分摊 + 手工充值/起件费。平台账单物流扣费只取平台结算账单里的物流流水，手工充值/起件费单独录入，互不重复。云仓只按 Sheet1 的快递价格与操作费汇总，拦截入库费默认按发货明细数占比分摊。
          </p>
          <Table
            rowKey="label"
            dataSource={rows}
            pagination={false}
            size="small"
            columns={[
              { title: '来源', dataIndex: 'label' },
              { title: '金额', dataIndex: 'value', align: 'right', render: (v: number, r: any) => <span style={{ fontWeight: r.strong ? 600 : 'normal' }}>{fmtMoney(v)}</span> },
            ]}
          />
          {cur?.code === 'douyin' && (
            <div style={{ marginTop: 12 }}>
              <Button size="small" onClick={async () => { setInsurance(await listDouyinInsurance(month)); setInsuranceOpen(true); }}>
                查看保费子明细（39 笔主账 + 71 条保单）
              </Button>
            </div>
          )}
        </div>
      );
    }
    if (t === 'rechargeInflow') {
      const rechargeFlows = flows.filter((f) => f.categoryL1 === 'withdrawal' && f.direction === 'income');
      return (
        <div>
          <p style={{ color: '#888' }}>充值流入 = 资金划转中收入方向的记录（如账户充值），仅资金监控，不计入销售/提现/经营收支。</p>
          <Table
            rowKey="id"
            size="small"
            dataSource={rechargeFlows}
            pagination={false}
            columns={FLOW_COLUMNS}
          />
        </div>
      );
    }
    if (l1Map[t]) return renderFlowTable(l1Map[t]);
    return null;
  };

  const stat = (title: string, value: number | undefined, type: string, opts?: { muted?: boolean; note?: string }) => (
    <Col xs={12} md={4} lg={4} xl={4}>
      <Card
        className="stat-card"
        hoverable
        style={{ cursor: 'pointer', ...(opts?.muted ? { background: '#fafafa', borderColor: '#eee' } : {}) }}
        onClick={() => openDrawer(type, title)}
      >
        <Statistic
          title={
            <span style={opts?.muted ? { color: '#999' } : undefined}>
              {title}
              {opts?.note && (
                <Tooltip title={opts.note}>
                  <span style={{ fontSize: 12, color: '#bbb', marginLeft: 4, cursor: 'help' }}>ⓘ</span>
                </Tooltip>
              )}
            </span>
          }
          value={value ?? 0}
          precision={2}
          valueStyle={opts?.muted ? { color: '#999' } : undefined}
        />
      </Card>
    </Col>
  );

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <DatePicker
          picker="month"
          value={dayjs(month)}
          onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
          allowClear={false}
        />
        <Button onClick={openEdit}>手动改数据</Button>
      </Space>

      {cur && cur.reconciled === false && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${cur.name} 本月尚未完成「平台账单 vs 聚水潭 ERP」销售对账确认，以下为待核对数据，未进入正式经营报表。请到「销售对账」页确认。`}
        />
      )}
      {cur && !cur.dataComplete && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${cur.name} 本月数据不完整，缺少：${cur.missing?.join('、')}，当前利润仅供参考。`}
        />
      )}
      {cur && cur.cloudBillPending && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${cur.name} 本月存在未确认的云仓物流批次，物流金额按「快递价格 + 操作费 + 拦截分摊」计算，请到「数据上传 → 云仓确认」核对。`}
        />
      )}
      {cur && cur.missingCostSkus?.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${cur.name} 部分 SKU 缺少成本（${cur.missingCostSkus.join('、')}），销售毛利按已知成本计算，缺失部分未计入。`}
        />
      )}

      <Card loading={loading} title={`${cur?.name ?? ''} · ${month} 利润概况（点击任意金额查看组成）`}>
        <Row gutter={[16, 16]}>
          {stat('销售收入合计', cur?.revenue, 'revenue')}
          {stat('退款合计', cur?.refund, 'refund')}
          {stat('净销售额', cur?.netRevenue, 'netRevenue')}
          {stat('经营总支出', cur?.totalExpense, 'totalExpense')}
          {stat('商品成本', cur?.productCost, 'productCost')}
          {stat('投流费用', cur?.adCost, 'adCost')}
          {stat('物流费用', cur?.logisticsCost, 'logisticsCost')}
          {stat('其他费用', cur?.otherCost, 'otherCost')}
          {stat('提现流出', cur?.withdrawal, 'withdrawal', { muted: true, note: '资金监控，不计经营收支' })}
          {stat('充值流入', cur?.rechargeInflow, 'rechargeInflow', { muted: true, note: '资金监控，不计经营收支' })}
          {stat('工资分摊', cur?.salaryCost, 'salaryCost')}
          {stat('销售毛利', cur?.salesGross, 'salesGross')}
          {stat('贡献毛利', cur?.contribution, 'contribution')}
          {stat('净利润', cur?.netProfit, 'netProfit')}
          <Col xs={12} md={4}>
            <Statistic
              title="销售毛利率"
              value={cur?.salesGrossMargin != null ? fmtPercent(cur.salesGrossMargin) : '未计算'}
            />
          </Col>
          <Col xs={12} md={4}>
            <Statistic
              title="贡献毛利率"
              value={cur?.contributionMargin != null ? fmtPercent(cur.contributionMargin) : '未计算'}
            />
          </Col>
          <Col xs={12} md={4}>
            <Statistic
              title="净利率"
              value={cur?.netMargin != null ? fmtPercent(cur.netMargin) : '未计算'}
            />
          </Col>
          <Col xs={12} md={4}>
            <div style={{ marginBottom: 4 }}>预警状态</div>
            <AlertTag level={cur?.alertLevel} />
            <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
              贡献毛利率警戒线{' '}
              {cur?.alertConfig?.contributionWarning != null
                ? fmtPercent(cur.alertConfig.contributionWarning)
                : '未设'}{' '}
              · 净利率警戒线{' '}
              {cur?.alertConfig?.netWarning != null ? fmtPercent(cur.alertConfig.netWarning) : '未设'}
            </div>
          </Col>
        </Row>
      </Card>

      <Card title="近 6 个月趋势" style={{ marginTop: 16 }}>
        <Chart option={trendOption} height={320} />
      </Card>

      <Card
        title={`原始流水（${flows.length} 笔）`}
        style={{ marginTop: 16 }}
        extra={
          recon ? (
            <Space size={16} wrap>
              <span>匹配率 {recon.matchRate != null ? fmtPercent(recon.matchRate) : '-'}</span>
              <span>未分类 {recon.unclassifiedFlows} 笔 / {fmtMoney(recon.unclassifiedAmount)}</span>
              <span>资金划转 {fmtMoney(recon.transferAmount)}</span>
            </Space>
          ) : null
        }
      >
        <Table
          rowKey="id"
          columns={[
            { title: '发生时间', dataIndex: 'occurTime', width: 140, render: (v: any) => (v ? String(v).slice(0, 16) : '-') },
            { title: '订单号', dataIndex: 'orderNo', width: 150, render: (v: any) => v || '-' },
            { title: '业务单号', dataIndex: 'flowNo', width: 170, render: (v: any) => v || '-' },
            { title: '方向', dataIndex: 'direction', width: 70, render: (v: string) => (v === 'income' ? <Tag color="green">收入</Tag> : <Tag color="red">支出</Tag>) },
            { title: '金额', dataIndex: 'stdAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
            { title: '原始类型', dataIndex: 'rawType', render: (v: any) => v || '-' },
            { title: '标准类目', dataIndex: 'categoryL1', width: 90, render: (v: string) => (v ? <Tag>{CATEGORY_TEXT[v] || v}</Tag> : <Tag color="orange">待分类</Tag>) },
            { title: '二级类目', dataIndex: 'categoryL2', width: 130, render: (v: any) => (v ? <Tag>{v}</Tag> : '-') },
            { title: 'Sheet', dataIndex: 'sourceSheet', width: 90, render: (v: any) => v || '-' },
            { title: '划转', dataIndex: 'isTransfer', width: 70, render: (v: number) => (v === 1 ? <Tag color="purple">划转</Tag> : '') },
            { title: '匹配', dataIndex: 'isMatched', width: 90, render: (v: number, r: any) => (v === 1 ? <Tag color="blue">已匹配</Tag> : r.orderNo ? <Tag>未匹配</Tag> : '-') },
          ]}
          dataSource={flows}
          pagination={{ pageSize: 20 }}
          size="small"
          scroll={{ x: 'max-content' }}
        />
      </Card>

      <Drawer
        title={`${drawer.title} · 组成明细`}
        open={drawer.open}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
        width={840}
      >
        {renderDrawerBody()}
      </Drawer>

      <Modal
        title={`抖音保费子明细 · ${month}`}
        open={insuranceOpen}
        onCancel={() => setInsuranceOpen(false)}
        footer={null}
        width={900}
      >
        {insurance && (
          <div>
            <p style={{ color: '#888' }}>
              主账保费扣款 <b>{insurance.mainFlowCount}</b> 笔，合计 {fmtMoney(insurance.mainFlowAmount)}；
              保单子明细 <b>{insurance.lineCount}</b> 条，合计 {fmtMoney(insurance.totalAmount)}（只作追溯，不重复计入利润）。
            </p>
            <Table
              rowKey={(r) => r.flowNo ?? r.id}
              size="small"
              dataSource={insurance.matched}
              pagination={{ pageSize: 20 }}
              columns={[
                { title: '动账流水号(主账)', dataIndex: 'flowNo', width: 220, render: (v: any) => v || '-' },
                { title: '主账金额', dataIndex: 'mainAmount', align: 'right', width: 100, render: (v: any) => (v != null ? fmtMoney(v) : '未匹配') },
                { title: '保单数', dataIndex: 'lineCount', align: 'right', width: 70 },
                { title: '子明细合计', dataIndex: 'subAmount', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                { title: '差额', align: 'right', width: 90, render: (_: any, r: any) => (r.mainAmount != null ? fmtMoney(Math.round((r.mainAmount - r.subAmount) * 100) / 100) : '-') },
              ]}
              expandable={{
                expandedRowRender: (r: any) => (
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={r.lines}
                    pagination={false}
                    columns={[
                      { title: '保险单号', dataIndex: 'insuranceNo', width: 260 },
                      { title: '关联子订单号', dataIndex: 'subOrderNo', width: 200, render: (v: any) => v || '-' },
                      { title: '摘要', dataIndex: 'description', width: 120, render: (v: any) => v || '-' },
                      { title: '动账时间', dataIndex: 'occurTime', width: 160, render: (v: any) => (v ? String(v).slice(0, 19) : '-') },
                      { title: '金额', dataIndex: 'amount', align: 'right', width: 80, render: (v: number) => fmtMoney(v) },
                    ]}
                  />
                ),
              }}
            />
          </div>
        )}
      </Modal>

      <Modal title={`手动修改 ${cur?.name ?? ''} ${month} 数据`} open={editOpen} onOk={saveEdit} onCancel={() => setEditOpen(false)}>
        <Form form={editForm} layout="vertical">
          <Form.Item name="revenue" label="销售收入"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="refund" label="退款金额"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="orders" label="订单数"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="adCost" label="投流费用"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="logisticsCost" label="物流费用"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="otherCost" label="其他费用"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="withdrawal" label="提现金额（不计入支出）"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Alert, Card, Col, DatePicker, Drawer, Radio, Row, Select, Space, Statistic, Table, Tag } from 'antd';
import { Link, useNavigate } from 'react-router-dom';
import dayjs, { Dayjs } from 'dayjs';
import { getExpenseBreakdown, getOverview, getPeriodSummary } from '../api';
import { fmtMoney, fmtPercent } from '../utils/format';
import Chart from '../components/Chart';
import AlertTag from '../components/AlertTag';

const nowMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [month, setMonth] = useState(nowMonth());
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [granularity, setGranularity] = useState<'month' | 'quarter' | 'year'>('month');
  const [periodYear, setPeriodYear] = useState(new Date().getFullYear());
  const [periodQuarter, setPeriodQuarter] = useState(1);
  const [periodSummary, setPeriodSummary] = useState<any>(null);
  const [drawer, setDrawer] = useState<{ open: boolean; title: string; type: string }>({
    open: false,
    title: '',
    type: '',
  });
  const [expenseBreakdown, setExpenseBreakdown] = useState<any>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);

  const drawerColumns: Record<string, any[]> = {
    netRevenue: [
      { title: '平台', dataIndex: 'name' },
      { title: '商品销售收入', dataIndex: 'goodsRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '平台补贴/优惠券收入', dataIndex: 'subsidy', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '平台费用返还', dataIndex: 'feeReturn', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '申诉补回', dataIndex: 'appeal', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '其他销售收入', dataIndex: 'otherRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '销售收入合计', dataIndex: 'revenue', align: 'right', render: (v: number) => <b>{fmtMoney(v)}</b> },
      { title: '商品退款', dataIndex: 'goodsRefund', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '优惠券退款扣回', dataIndex: 'couponRefund', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '退款合计', dataIndex: 'refund', align: 'right', render: (v: number) => <b>{fmtMoney(v)}</b> },
      { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => <b>{fmtMoney(v)}</b> },
    ],
    totalExpense: [
      { title: '平台', dataIndex: 'name', fixed: 'left' },
      { title: '商品成本', dataIndex: 'productCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '投流费用', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '物流费用', dataIndex: 'logisticsCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '其他费用', dataIndex: 'otherCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '工资分摊', dataIndex: 'salaryCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '合计', dataIndex: 'totalExpense', align: 'right', render: (v: number) => fmtMoney(v) },
    ],
    salesGross: [
      { title: '平台', dataIndex: 'name' },
      { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '商品成本', dataIndex: 'productCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '销售毛利', dataIndex: 'salesGross', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '销售毛利率', dataIndex: 'salesGrossMargin', render: (v: number | null) => (v != null ? fmtPercent(v) : '未计算') },
    ],
    netProfit: [
      { title: '平台', dataIndex: 'name' },
      { title: '工资分摊', dataIndex: 'salaryCost', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '净利润', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
      { title: '净利率', dataIndex: 'netMargin', render: (v: number | null) => (v != null ? fmtPercent(v) : '未计算') },
    ],
    ratio: [
      { title: '平台', dataIndex: 'name' },
      {
        title: '销售毛利率',
        render: (_: any, r: any) =>
          r.salesGrossMargin != null
            ? `${fmtPercent(r.salesGrossMargin)} = ${fmtMoney(r.salesGross)} ÷ ${fmtMoney(r.netRevenue)}`
            : '未计算',
      },
      {
        title: '净利率',
        render: (_: any, r: any) =>
          r.netMargin != null
            ? `${fmtPercent(r.netMargin)} = ${fmtMoney(r.netProfit)} ÷ ${fmtMoney(r.netRevenue)}`
            : '未计算',
      },
    ],
  };

  const formulaMap: Record<string, string> = {
    netRevenue: '销售收入合计 = 商品销售收入 + 平台补贴/优惠券收入 + 平台费用返还 + 申诉补回 + 其他销售收入；净销售额 = 销售收入合计 - 退款合计',
    totalExpense: '经营总支出 = 商品成本 + 投流费用 + 物流费用 + 其他费用 + 工资分摊（平台服务费、佣金、公益捐赠、售后/罚款等均在「其他费用」下钻中查看；不含退款、提现、转账、充值）',
    salesGross: '销售毛利 = 净销售额 - 商品成本',
    netProfit: '净利润 = 净销售额 - 经营总支出',
    ratio: '销售毛利率 = 销售毛利 ÷ 净销售额；净利率 = 净利润 ÷ 净销售额',
  };

  const openDrawer = (title: string, type: string) => {
    setDrawer({ open: true, title, type });
    if (type === 'totalExpense') {
      setBreakdownLoading(true);
      getExpenseBreakdown(month)
        .then((d: any) => setExpenseBreakdown(d))
        .catch(() => setExpenseBreakdown(null))
        .finally(() => setBreakdownLoading(false));
    }
  };

  useEffect(() => {
    setLoading(true);
    getOverview(month)
      .then((ov) => setOverview(ov as any))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [month]);

  useEffect(() => {
    if (granularity === 'month') return;
    setLoading(true);
    getPeriodSummary(granularity, periodYear, granularity === 'quarter' ? periodQuarter : undefined)
      .then((d: any) => setPeriodSummary(d))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [granularity, periodYear, periodQuarter]);

  const columns: any[] = [
    { title: '平台', dataIndex: 'name', fixed: 'left' },
    { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '商品成本', dataIndex: 'productCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '投流', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '物流', dataIndex: 'logisticsCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '其他', dataIndex: 'otherCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '工资', dataIndex: 'salaryCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '销售毛利', dataIndex: 'salesGross', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '净利润', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '净利率', dataIndex: 'netMargin', render: (v: number | null) => (v != null ? fmtPercent(v) : '-') },
    { title: '状态', dataIndex: 'alertLevel', render: (v: string) => <AlertTag level={v} /> },
    {
      title: '数据完整',
      render: (_: any, r: any) => {
        if (r.reconciled === false) return <Tag color="red">销售待核对</Tag>;
        if (r.cloudBillPending) return <Tag color="orange">物流待对账</Tag>;
        return r.missing?.length ? <Tag color="orange">缺{r.missing.join('、')}</Tag> : <Tag color="green">完整</Tag>;
      },
    },
    { title: '操作', fixed: 'right', render: (_: any, r: any) => <Link to={`/platform/${r.platformId}`}>详情</Link> },
  ];

  // 经营总支出下钻：费用组成（5类）+ 工资独立查看项 + 各平台支出（两层视图）
  const platformExpenseRows = (() => {
    if (!expenseBreakdown) return [];
    const total = expenseBreakdown.total ?? 0;
    return (expenseBreakdown.platforms ?? []).map((p: any) => ({
      platformId: p.platformId,
      name: p.name,
      amount: p.totalExpense,
      pct: total > 0 ? Math.round((p.totalExpense / total) * 10000) / 100 : 0,
    }));
  })();

  const keyMetricsOption = {
    tooltip: { trigger: 'axis' },
    grid: { left: 80, right: 20, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: ['净销售额', '经营总支出', '销售毛利', '净利润'] },
    yAxis: { type: 'value' },
    series: [{
      name: '本月金额',
      type: 'bar',
      data: [
        overview?.totalNetRevenue ?? 0,
        overview?.totalExpense ?? 0,
        overview?.totalSalesGross ?? 0,
        overview?.totalNetProfit ?? 0,
      ],
    }],
  };

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Radio.Group value={granularity} onChange={(e) => setGranularity(e.target.value)}>
          <Radio.Button value="month">月度</Radio.Button>
          <Radio.Button value="quarter">季度</Radio.Button>
          <Radio.Button value="year">年度</Radio.Button>
        </Radio.Group>
        {granularity === 'month' ? (
          <>
            <Tag color="blue">账单月经营（收入/退款/费用按平台资金发生月）</Tag>
            <DatePicker
              picker="month"
              value={dayjs(month)}
              onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
              allowClear={false}
            />
          </>
        ) : (
          <>
            <Select style={{ width: 110 }} value={periodYear} onChange={setPeriodYear} options={[2025, 2026, 2027].map((y) => ({ value: y, label: `${y}年` }))} />
            {granularity === 'quarter' && (
              <Select style={{ width: 100 }} value={periodQuarter} onChange={setPeriodQuarter} options={[1, 2, 3, 4].map((q) => ({ value: q, label: `Q${q}` }))} />
            )}
            <Tag color="green">正式关账数据（仅已确认月份）</Tag>
          </>
        )}
      </Space>

      {granularity !== 'month' && (
        <div>
          {periodSummary && !periodSummary.complete && (
            <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`当前汇总不完整，缺少：${periodSummary.missingMonths.join('、')}`} />
          )}
          {periodSummary && (
            <Row gutter={[16, 16]}>
              <Col xs={12} md={6}><Card><Statistic title="销售收入" value={periodSummary.total.revenue} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="退款" value={periodSummary.total.refund} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="净销售额" value={periodSummary.total.netRevenue} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="商品成本" value={periodSummary.total.productCost} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="投流费用" value={periodSummary.total.adCost} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="物流费用" value={periodSummary.total.logisticsCost} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="其他费用" value={periodSummary.total.otherCost} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="工资" value={periodSummary.total.salaryCost} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="经营总支出" value={periodSummary.total.totalExpense} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="销售毛利" value={periodSummary.total.salesGross} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="经营利润" value={periodSummary.total.netProfit} precision={2} /></Card></Col>
              <Col xs={12} md={6}><Card><Statistic title="净利率" value={periodSummary.total.netMargin != null ? fmtPercent(periodSummary.total.netMargin) : '—'} /></Card></Col>
            </Row>
          )}
          {periodSummary && (
            <Card title="各月金额" size="small" style={{ marginTop: 16 }}>
              <Table rowKey="month" size="small" dataSource={periodSummary.monthRows} pagination={false} scroll={{ x: 'max-content' }} columns={[
                { title: '月份', dataIndex: 'month', width: 90 },
                { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '经营总支出', dataIndex: 'totalExpense', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '经营利润', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
              ]} />
            </Card>
          )}
          {periodSummary && (
            <Card title="各平台对比" size="small" style={{ marginTop: 16 }}>
              <Table rowKey="platformId" size="small" dataSource={periodSummary.platforms} pagination={false} columns={[
                { title: '平台', dataIndex: 'name' },
                { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '经营利润', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '净利率', dataIndex: 'netMargin', align: 'right', render: (v: number | null) => (v != null ? fmtPercent(v) : '—') },
              ]} />
            </Card>
          )}
        </div>
      )}

      {granularity === 'month' && overview && overview.incompletePlatforms?.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={overview.notice || '部分平台数据未上传完整，当前利润数据仅供参考。'}
        />
      )}

      {granularity === 'month' && (<>
      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('净销售额', 'netRevenue')}>
            <Statistic title="本月净销售额" value={overview?.totalNetRevenue ?? 0} precision={2} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('经营总支出', 'totalExpense')}>
            <Statistic
              title="本月经营总支出"
              value={overview?.totalExpense ?? 0}
              precision={2}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('销售毛利', 'salesGross')}>
            <Statistic title="销售毛利" value={overview?.totalSalesGross ?? 0} precision={2} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('净利润', 'netProfit')}>
            <Statistic
              title="本月净利润"
              value={overview?.totalNetProfit ?? 0}
              precision={2}
              valueStyle={{ color: (overview?.totalNetProfit ?? 0) >= 0 ? '#389e0d' : '#cf1322' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('销售毛利率', 'ratio')}>
            <Statistic
              title="销售毛利率"
              value={overview?.salesGrossMargin != null ? fmtPercent(overview.salesGrossMargin) : '未计算'}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('净利率', 'ratio')}>
            <Statistic
              title="净利率"
              value={overview?.netMargin != null ? fmtPercent(overview.netMargin) : '未计算'}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('平台状态', 'platformStatus')}>
            <Statistic title="盈利平台" value={overview?.profitPlatformCount ?? 0} suffix={`/ ${overview?.platformCount ?? 0}`} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('平台状态', 'platformStatus')}>
            <Statistic
              title="亏损平台"
              value={overview?.lossPlatformCount ?? 0}
              valueStyle={{ color: (overview?.lossPlatformCount ?? 0) > 0 ? '#cf1322' : '#389e0d' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card className="stat-card" hoverable style={{ cursor: 'pointer' }} onClick={() => openDrawer('平台状态', 'platformStatus')}>
            <Statistic title="未计算平台" value={overview?.uncalculatedCount ?? 0} />
          </Card>
        </Col>
      </Row>

      <Card title="各平台对比（点击任意行进入平台详情下钻）" style={{ marginTop: 16 }}>
        <Table
          rowKey="platformId"
          columns={columns}
          dataSource={overview?.platforms ?? []}
          pagination={false}
          size="small"
          loading={loading}
          scroll={{ x: 'max-content' }}
          onRow={(r) => ({
            style: { cursor: 'pointer' },
            onClick: () => navigate(`/platform/${r.platformId}`),
          })}
        />
      </Card>

      <Card title={`本月经营指标（${month}）`} style={{ marginTop: 16 }}>
        <Chart option={keyMetricsOption} height={300} />
      </Card>
      </>)}

      <Drawer
        title={`${drawer.title} · 组成明细`}
        open={drawer.open}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
        width={900}
      >
        {formulaMap[drawer.type] && <p style={{ color: '#888', marginBottom: 12 }}>{formulaMap[drawer.type]}</p>}
        {drawer.type === 'totalExpense' ? (
          breakdownLoading ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#888' }}>加载中…</div>
          ) : expenseBreakdown ? (
            <div>
              <Card size="small" title="费用组成" style={{ marginBottom: 12 }}>
                <Table
                  rowKey="key"
                  size="small"
                  pagination={false}
                  dataSource={expenseBreakdown.categories}
                  columns={[
                    { title: '支出项目', dataIndex: 'category', render: (v: string) => <b>{v}</b> },
                    { title: '金额', dataIndex: 'amount', align: 'right', render: (v: number) => fmtMoney(v) },
                    { title: '占总支出比例', dataIndex: 'pct', align: 'right', render: (v: number) => `${Number(v).toFixed(2)}%` },
                  ]}
                  summary={() => (
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}><b>总计</b></Table.Summary.Cell>
                      <Table.Summary.Cell index={1} align="right"><b>{fmtMoney(expenseBreakdown.total)}</b></Table.Summary.Cell>
                      <Table.Summary.Cell index={2} align="right"><b>100.00%</b></Table.Summary.Cell>
                    </Table.Summary.Row>
                  )}
                />
                <div style={{ marginTop: 8, color: '#888', fontSize: 12 }}>
                  工资（独立查看项）= <b style={{ color: '#333' }}>{fmtMoney(expenseBreakdown.salary?.total ?? 0)}</b>（与上表「工资分摊」是同一笔，仅作独立查看，不重复计入总计）。
                </div>
              </Card>

              <Card size="small" title="各平台支出">
                <Table
                  rowKey="platformId"
                  size="small"
                  pagination={false}
                  dataSource={platformExpenseRows}
                  columns={[
                    { title: '平台', dataIndex: 'name', render: (v: string) => <b>{v}</b> },
                    { title: '支出金额', dataIndex: 'amount', align: 'right', render: (v: number) => fmtMoney(v) },
                    { title: '占总支出比例', dataIndex: 'pct', align: 'right', render: (v: number) => `${Number(v).toFixed(2)}%` },
                  ]}
                  summary={() => (
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}><b>合计</b></Table.Summary.Cell>
                      <Table.Summary.Cell index={1} align="right"><b>{fmtMoney(expenseBreakdown.total)}</b></Table.Summary.Cell>
                      <Table.Summary.Cell index={2} align="right"><b>100.00%</b></Table.Summary.Cell>
                    </Table.Summary.Row>
                  )}
                />
              </Card>
            </div>
          ) : (
            <div style={{ padding: 24, textAlign: 'center', color: '#888' }}>暂无数据</div>
          )
        ) : drawer.type === 'platformStatus' ? (
          <Table rowKey="platformId" columns={columns} dataSource={overview?.platforms ?? []} pagination={false} size="small" />
        ) : (
          <Table
            rowKey="platformId"
            columns={drawerColumns[drawer.type] ?? []}
            dataSource={overview?.platforms ?? []}
            pagination={false}
            size="small"
            scroll={{ x: 'max-content' }}
            summary={() => {
              const cols = drawerColumns[drawer.type] ?? [];
              const data = overview?.platforms ?? [];
              const RATE_KEYS = new Set(['salesGrossMargin', 'contributionMargin', 'netMargin']);
              return (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}><b>合计</b></Table.Summary.Cell>
                  {cols.slice(1).map((c: any, i) => {
                    const idx = i + 1;
                    if (c.dataIndex && !RATE_KEYS.has(c.dataIndex)) {
                      const sum = data.reduce((s, r) => s + (Number(r[c.dataIndex]) || 0), 0);
                      return <Table.Summary.Cell key={c.dataIndex} index={idx} align="right"><b>{fmtMoney(sum)}</b></Table.Summary.Cell>;
                    }
                    return <Table.Summary.Cell key={idx} index={idx} />;
                  })}
                </Table.Summary.Row>
              );
            }}
          />
        )}
      </Drawer>
    </div>
  );
}

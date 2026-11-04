import { useEffect, useState } from 'react';
import { Button, Card, DatePicker, Radio, Select, Space, Table, Tag, Alert } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { monthlyReport, getPeriodSummary } from '../api';
import { useAuthStore } from '../store/auth';
import { currentMonth, fmtMoney, fmtPercent } from '../utils/format';
import AlertTag from '../components/AlertTag';

export default function Report() {
  const [granularity, setGranularity] = useState<'month' | 'quarter' | 'year'>('month');
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<any>(null);
  const [periodYear, setPeriodYear] = useState(new Date().getFullYear());
  const [periodQuarter, setPeriodQuarter] = useState(1);
  const [periodData, setPeriodData] = useState<any>(null);

  useEffect(() => {
    if (granularity === 'month') monthlyReport(month).then((d: any) => setData(d));
    else getPeriodSummary(granularity, periodYear, granularity === 'quarter' ? periodQuarter : undefined).then((d: any) => setPeriodData(d));
  }, [granularity, month, periodYear, periodQuarter]);

  const downloadMonth = async () => {
    const token = useAuthStore.getState().token;
    const res = await fetch(`/api/report/export?month=${month}`, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PVM经营月报_${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPeriod = async () => {
    const token = useAuthStore.getState().token;
    const q = granularity === 'quarter' ? periodQuarter : '';
    const res = await fetch(`/api/report/period/export?type=${granularity}&year=${periodYear}&quarter=${q}`, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = granularity === 'year' ? `PVM经营年报_${periodYear}.csv` : `PVM经营季报_${periodYear}-Q${periodQuarter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: any[] = [
    { title: '平台', dataIndex: 'name' },
    { title: '销售收入', dataIndex: 'revenue', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '退款', dataIndex: 'refund', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '净收入', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '产品成本', dataIndex: 'productCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '投流', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '物流', dataIndex: 'logisticsCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '其他', dataIndex: 'otherCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '提现', dataIndex: 'withdrawal', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '工资分摊', dataIndex: 'salaryCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '毛利', dataIndex: 'grossProfit', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '净利', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '毛利率', dataIndex: 'grossMargin', render: (v: number) => fmtPercent(v) },
    { title: '净利率', dataIndex: 'netMargin', render: (v: number) => fmtPercent(v) },
    { title: '状态', dataIndex: 'alertLevel', render: (v: string) => <AlertTag level={v} /> },
  ];

  const periodColumns: any[] = [
    { title: '平台', dataIndex: 'name' },
    { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '经营利润', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '净利率', dataIndex: 'netMargin', align: 'right', render: (v: number | null) => (v != null ? fmtPercent(v) : '—') },
  ];

  return (
    <Card
      title={`报表导出`}
      extra={
        <Space wrap>
          <Radio.Group value={granularity} onChange={(e) => setGranularity(e.target.value)}>
            <Radio.Button value="month">月度</Radio.Button>
            <Radio.Button value="quarter">季度</Radio.Button>
            <Radio.Button value="year">年度</Radio.Button>
          </Radio.Group>
          {granularity === 'month' ? (
            <>
              <DatePicker picker="month" value={dayjs(month)} allowClear={false} onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))} />
              <Button type="primary" icon={<DownloadOutlined />} onClick={downloadMonth}>导出 CSV</Button>
            </>
          ) : (
            <>
              <Select style={{ width: 110 }} value={periodYear} onChange={setPeriodYear} options={[2025, 2026, 2027].map((y) => ({ value: y, label: `${y}年` }))} />
              {granularity === 'quarter' && <Select style={{ width: 100 }} value={periodQuarter} onChange={setPeriodQuarter} options={[1, 2, 3, 4].map((q) => ({ value: q, label: `Q${q}` }))} />}
              <Button type="primary" icon={<DownloadOutlined />} onClick={downloadPeriod}>导出 CSV</Button>
            </>
          )}
        </Space>
      }
    >
      {granularity === 'month' ? (
        <Table
          rowKey="platformId"
          columns={columns}
          dataSource={data?.platforms ?? []}
          pagination={false}
          size="small"
          scroll={{ x: 'max-content' }}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0}>合计</Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right">{fmtMoney(data?.totalRevenue)}</Table.Summary.Cell>
              <Table.Summary.Cell index={2} />
              <Table.Summary.Cell index={3} align="right">{fmtMoney(data?.totalNetRevenue)}</Table.Summary.Cell>
              <Table.Summary.Cell index={4} />
              <Table.Summary.Cell index={5} />
              <Table.Summary.Cell index={6} />
              <Table.Summary.Cell index={7} />
              <Table.Summary.Cell index={8} />
              <Table.Summary.Cell index={9} />
              <Table.Summary.Cell index={10} align="right">{fmtMoney(data?.totalGrossProfit)}</Table.Summary.Cell>
              <Table.Summary.Cell index={11} align="right">{fmtMoney(data?.totalNetProfit)}</Table.Summary.Cell>
              <Table.Summary.Cell index={12}>{fmtPercent(data?.grossMargin)}</Table.Summary.Cell>
              <Table.Summary.Cell index={13}>{fmtPercent(data?.netMargin)}</Table.Summary.Cell>
              <Table.Summary.Cell index={14} />
            </Table.Summary.Row>
          )}
        />
      ) : (
        <div>
          {periodData && !periodData.complete && (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={`当前汇总不完整，缺少：${periodData.missingMonths.join('、')}`} />
          )}
          {periodData && (
            <Space wrap style={{ marginBottom: 12 }}>
              <Tag>销售收入 {fmtMoney(periodData.total.revenue)}</Tag>
              <Tag>退款 {fmtMoney(periodData.total.refund)}</Tag>
              <Tag>净销售额 {fmtMoney(periodData.total.netRevenue)}</Tag>
              <Tag>经营总支出 {fmtMoney(periodData.total.totalExpense)}</Tag>
              <Tag>经营利润 {fmtMoney(periodData.total.netProfit)}</Tag>
              <Tag>净利率 {periodData.total.netMargin != null ? fmtPercent(periodData.total.netMargin) : '—'}</Tag>
            </Space>
          )}
          {periodData && (
            <Table rowKey="platformId" columns={periodColumns} dataSource={periodData.platforms} pagination={false} size="small" />
          )}
          {periodData && (
            <Table
              rowKey="month"
              size="small"
              style={{ marginTop: 12 }}
              dataSource={periodData.monthRows}
              pagination={false}
              columns={[
                { title: '月份', dataIndex: 'month', width: 90 },
                { title: '净销售额', dataIndex: 'netRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '经营总支出', dataIndex: 'totalExpense', align: 'right', render: (v: number) => fmtMoney(v) },
                { title: '经营利润', dataIndex: 'netProfit', align: 'right', render: (v: number) => fmtMoney(v) },
              ]}
            />
          )}
        </div>
      )}
    </Card>
  );
}

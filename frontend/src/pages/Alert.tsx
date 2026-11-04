import { useEffect, useState } from 'react';
import { Button, Card, DatePicker, InputNumber, message, Select, Space, Table, Tag } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { getAlertStatus, getAlertSuggestions, listAlertConfigs, updateAlertConfigs } from '../api';
import { currentMonth, fmtPercent } from '../utils/format';
import AlertTag from '../components/AlertTag';

const pctInput = {
  formatter: (v: any) => (v != null ? `${(v * 100).toFixed(2)}%` : ''),
  parser: (v: any) => {
    const s = String(v || '').replace('%', '').trim();
    return s === '' ? null : Number(s) / 100;
  },
};

export default function Alert() {
  const [configs, setConfigs] = useState<any[]>([]);
  const [status, setStatus] = useState<any[]>([]);
  const [month, setMonth] = useState(currentMonth());
  const [method, setMethod] = useState('history');
  const [bufW, setBufW] = useState(5);
  const [bufS, setBufS] = useState(10);
  const [suggesting, setSuggesting] = useState(false);

  const load = () => {
    listAlertConfigs().then((d: any) => setConfigs(d));
    getAlertStatus(month).then((d: any) => setStatus(d));
  };
  useEffect(load, [month]);

  const setVal = (platformId: number, field: string, value: number | null) => {
    setConfigs((arr) => arr.map((c) => (c.platformId === platformId ? { ...c, [field]: value } : c)));
  };

  const suggest = async () => {
    setSuggesting(true);
    try {
      const list: any[] = (await getAlertSuggestions({
        method,
        bufferWarning: bufW,
        bufferSevere: bufS,
      })) as unknown as any[];
      const map = new Map(list.map((s) => [s.platformId, s]));
      setConfigs((arr) =>
        arr.map((c) => {
          const s = map.get(c.platformId);
          if (!s) return c;
          return {
            ...c,
            salesGrossTarget: s.salesGrossTarget ?? null,
            salesGrossWarning: s.salesGrossWarning ?? null,
            salesGrossSevere: s.salesGrossSevere ?? null,
            contributionTarget: s.contributionTarget ?? null,
            contributionWarning: s.contributionWarning ?? null,
            contributionSevere: s.contributionSevere ?? null,
            netTarget: s.netTarget ?? null,
            netWarning: s.netWarning ?? null,
            netSevere: s.netSevere ?? null,
            source: s.source,
            sourceText: s.months ? `${s.sourceText}(${s.months}个月)` : s.sourceText,
            confirmed: 0,
          };
        }),
      );
      message.success('已生成建议值，请核对后点击「保存并确认」生效');
    } catch {
      /* ignore */
    } finally {
      setSuggesting(false);
    }
  };

  const save = async () => {
    await updateAlertConfigs({
      configs: configs.map((c) => ({
        platformId: c.platformId,
        source: c.source,
        salesGrossTarget: c.salesGrossTarget ?? null,
        salesGrossWarning: c.salesGrossWarning ?? null,
        salesGrossSevere: c.salesGrossSevere ?? null,
        contributionTarget: c.contributionTarget ?? null,
        contributionWarning: c.contributionWarning ?? null,
        contributionSevere: c.contributionSevere ?? null,
        netTarget: c.netTarget ?? null,
        netWarning: c.netWarning ?? null,
        netSevere: c.netSevere ?? null,
      })),
    });
    message.success('警戒线已保存并确认生效');
    load();
  };

  const renderInput = (field: string) => (_: any, r: any) => (
    <InputNumber
      size="small"
      min={0}
      max={1}
      step={0.01}
      style={{ width: 88 }}
      value={r[field] ?? null}
      {...pctInput}
      onChange={(v: any) => setVal(r.platformId, field, v == null ? null : v)}
    />
  );

  const metricGroup = (title: string, prefix: string) => ({
    title,
    children: [
      { title: '目标线', width: 100, render: renderInput(`${prefix}Target`) },
      { title: '警戒线', width: 100, render: renderInput(`${prefix}Warning`) },
      { title: '严重线', width: 100, render: renderInput(`${prefix}Severe`) },
    ],
  });

  const columns: any[] = [
    { title: '平台', dataIndex: 'platformName', fixed: 'left', width: 90 },
    metricGroup('销售毛利率', 'salesGross'),
    metricGroup('贡献毛利率', 'contribution'),
    metricGroup('净利率', 'net'),
    {
      title: '来源',
      dataIndex: 'sourceText',
      width: 130,
      render: (v: string, r: any) => (
        <Space size={4}>
          <span>{v || '未设置'}</span>
          {r.confirmed === 1 ? <Tag color="green">已确认</Tag> : <Tag>未确认</Tag>}
        </Space>
      ),
    },
  ];

  const statusColumns: any[] = [
    { title: '平台', dataIndex: 'name' },
    { title: '销售毛利率', dataIndex: 'salesGrossMargin', render: (v: number | null) => (v != null ? fmtPercent(v) : '未计算') },
    { title: '贡献毛利率', dataIndex: 'contributionMargin', render: (v: number | null) => (v != null ? fmtPercent(v) : '未计算') },
    { title: '净利率', dataIndex: 'netMargin', render: (v: number | null) => (v != null ? fmtPercent(v) : '未计算') },
    { title: '状态', dataIndex: 'level', render: (v: string) => <AlertTag level={v} /> },
  ];

  return (
    <div>
      <Card
        title="警戒线设置（销售毛利率 / 贡献毛利率 / 净利率 × 目标线 / 警戒线 / 严重线）"
        extra={<Button type="primary" onClick={save}>保存并确认生效</Button>}
      >
        <Space style={{ marginBottom: 16 }} wrap>
          <span>生成建议值：</span>
          <Select
            value={method}
            style={{ width: 200 }}
            onChange={setMethod}
            options={[
              { value: 'history', label: '根据过去 3~6 个月实际数据' },
              { value: 'product_mix', label: '根据标准单品模型 × 销售结构' },
            ]}
          />
          <span>缓冲：警戒线 = 目标 −</span>
          <InputNumber min={0} max={30} value={bufW} onChange={(v) => setBufW(v ?? 5)} style={{ width: 60 }} addonAfter="pp" />
          <span>，严重线 = 目标 −</span>
          <InputNumber min={0} max={30} value={bufS} onChange={(v) => setBufS(v ?? 10)} style={{ width: 60 }} addonAfter="pp" />
          <Button loading={suggesting} onClick={suggest}>生成建议值</Button>
        </Space>
        <p style={{ color: '#888' }}>
          未确认的建议值不会触发预警。数值以百分比显示（如 20% 填 0.2）。目标线为经营目标，低于警戒线显示黄色，低于严重线显示红色。
        </p>
        <Table
          rowKey="platformId"
          columns={columns}
          dataSource={configs}
          pagination={false}
          size="middle"
          scroll={{ x: 'max-content' }}
        />
      </Card>

      <Card
        title="当前预警状态"
        style={{ marginTop: 16 }}
        extra={
          <DatePicker
            picker="month"
            value={dayjs(month)}
            allowClear={false}
            onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
          />
        }
      >
        <Table rowKey="platformId" columns={statusColumns} dataSource={status} pagination={false} size="middle" />
      </Card>
    </div>
  );
}

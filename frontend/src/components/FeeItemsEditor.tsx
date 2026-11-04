import { useState } from 'react';
import { Button, Checkbox, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Tooltip } from 'antd';
import { ImportOutlined, PlusOutlined } from '@ant-design/icons';
import { getEffectiveFeeTemplates, listFeeTemplates, saveFeeTemplate } from '../api';
import { fmtMoney, fmtPercent } from '../utils/format';

export interface FeeItem {
  name?: string;
  calcType?: string;
  rate?: number;
  amount?: number;
  base?: string;
  enabled?: number;
  source?: string; // 平台费用库 / 活动方案 / 本次新增
}

const CALC_TYPES = [
  { value: 'percent_trade', label: '按成交金额比例' },
  { value: 'percent_paid', label: '按实付金额比例' },
  { value: 'per_order', label: '每单固定金额' },
  { value: 'per_item', label: '每件固定金额' },
  { value: 'fixed', label: '整场一次性金额' },
  { value: 'manual', label: '手工输入金额' },
];

const calcTypeLabel = (v?: string) => CALC_TYPES.find((c) => c.value === v)?.label ?? v ?? '-';

const baseLabel = (calcType?: string) =>
  calcType === 'percent_trade' ? '成交金额'
    : calcType === 'percent_paid' ? '实付金额'
    : calcType === 'per_order' ? '订单数'
    : calcType === 'per_item' ? '件数'
    : '一次性';

const pctInput = {
  formatter: (v: any) => (v != null ? `${(v * 100).toFixed(2)}%` : ''),
  parser: (v: any) => Number(String(v || '').replace('%', '')) / 100,
};

const sourceColor = (s?: string) =>
  s === '平台费用库' ? 'blue' : s === '活动方案' ? 'purple' : 'orange';

/**
 * 动态费用列表编辑器：用于活动方案模板 / 新建测算。
 * 支持从平台费用库带入、新增/编辑/删除/启停费用项，并可选择把修改保存回平台费用库。
 */
export default function FeeItemsEditor({
  value,
  onChange,
  platformId,
  allowSaveToLibrary = false,
}: {
  value: FeeItem[];
  onChange: (items: FeeItem[]) => void;
  platformId?: number;
  allowSaveToLibrary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FeeItem | null>(null);
  const [form] = Form.useForm();
  const calcType = Form.useWatch('calcType', form);

  const setItem = (i: number, patch: any) =>
    onChange(value.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));

  // 从平台费用库带入当前生效费用（按名称去重，已存在的保留现有值）
  const importFromLibrary = async () => {
    if (!platformId) return;
    const eff = (await getEffectiveFeeTemplates(platformId)) as unknown as any[];
    const existing = new Set(value.map((x) => (x.name ?? '').trim()));
    const added: FeeItem[] = [];
    for (const t of eff) {
      const name = String(t.name ?? '').trim();
      if (!name || existing.has(name)) continue;
      existing.add(name);
      added.push({
        name,
        calcType: t.calcType,
        rate: Number(t.rate ?? 0),
        amount: Number(t.amount ?? 0),
        base: t.base ?? null,
        enabled: t.enabled ?? 1,
        source: '平台费用库',
      });
    }
    if (!added.length) return;
    onChange([...value, ...added]);
  };

  const openForm = (item?: FeeItem) => {
    setEditing(item ?? null);
    form.setFieldsValue(
      item
        ? { name: item.name, calcType: item.calcType, rate: item.rate ?? 0, amount: item.amount ?? 0, enabled: item.enabled !== 0, saveToLibrary: false }
        : { name: '', calcType: 'percent_paid', rate: 0, amount: 0, enabled: true, saveToLibrary: false },
    );
    setOpen(true);
  };

  const submit = async () => {
    const v = await form.validateFields();
    const item: FeeItem = {
      name: v.name,
      calcType: v.calcType,
      rate: v.calcType?.includes('percent') ? v.rate : 0,
      amount: v.calcType?.includes('percent') ? 0 : v.amount,
      base: null,
      enabled: v.enabled ? 1 : 0,
      source: editing?.source ?? '本次新增',
    };

    // 主动选择「保存回平台费用库」时，覆盖库中同名费用（不存在则新建）
    if (v.saveToLibrary && platformId) {
      const lib = (await listFeeTemplates(platformId)) as unknown as any[];
      const found = lib.find((t: any) => (t.name ?? '').trim() === String(item.name).trim());
      await saveFeeTemplate({
        id: found?.id,
        platformId,
        name: item.name,
        calcType: item.calcType,
        rate: item.rate,
        amount: item.amount,
        base: item.base,
        enabled: item.enabled,
        effectiveFrom: found?.effectiveFrom ?? null,
        effectiveTo: found?.effectiveTo ?? null,
      });
    }

    const idx = editing ? value.indexOf(editing) : -1;
    onChange(idx >= 0 ? value.map((x, i) => (i === idx ? item : x)) : [...value, item]);
    setOpen(false);
    setEditing(null);
  };

  const columns: any[] = [
    { title: '费用名称', dataIndex: 'name', render: (v: any) => v || '-' },
    { title: '类型', dataIndex: 'calcType', width: 150, render: (v: any) => calcTypeLabel(v) },
    { title: '计算基数', dataIndex: 'calcType', width: 100, render: (v: any) => baseLabel(v) },
    {
      title: '费率/金额',
      width: 110,
      align: 'right',
      render: (_: any, r: FeeItem) =>
        r.calcType?.includes('percent') ? fmtPercent(r.rate ?? 0) : fmtMoney(r.amount ?? 0),
    },
    {
      title: '来源',
      dataIndex: 'source',
      width: 110,
      render: (v: string) => <Tag color={sourceColor(v)}>{v || '本次新增'}</Tag>,
    },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 70,
      render: (v: number, r: FeeItem, i: number) => (
        <a onClick={() => setItem(i, { enabled: v === 0 ? 1 : 0 })}>
          {v === 0 ? <Tag>停用</Tag> : <Tag color="green">启用</Tag>}
        </a>
      ),
    },
    {
      title: '操作',
      width: 110,
      render: (_: any, r: FeeItem, i: number) => (
        <Space>
          <a onClick={() => openForm(r)}>编辑</a>
          <a style={{ color: '#cf1322' }} onClick={() => onChange(value.filter((_, idx) => idx !== i))}>删除</a>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, padding: 12, marginBottom: 12, background: '#fafafa' }}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>费用项目（动态列表）</div>
      <Space style={{ marginBottom: 12 }}>
        <Button icon={<ImportOutlined />} disabled={!platformId} onClick={importFromLibrary}>
          带入平台费用库
        </Button>
        <Button icon={<PlusOutlined />} onClick={() => openForm()}>新增费用项</Button>
        {!platformId && <span style={{ color: '#888', fontSize: 12 }}>选择平台后可从平台费用库带入</span>}
      </Space>
      <Table rowKey={(_r, i) => String(i)} size="small" columns={columns} dataSource={value} pagination={false} locale={{ emptyText: '暂无费用项，可「带入平台费用库」或「新增费用项」' }} />
      <Modal title={editing ? '编辑费用项' : '新增费用项'} open={open} onOk={submit} onCancel={() => { setOpen(false); setEditing(null); }}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="费用名称" rules={[{ required: true }]}><Input placeholder="如：平台佣金 / 技术服务费" /></Form.Item>
          <Form.Item name="calcType" label="计算类型" rules={[{ required: true }]}>
            <Select options={CALC_TYPES} />
          </Form.Item>
          {calcType?.includes('percent') ? (
            <Form.Item name="rate" label="费率（0~1）"><InputNumber min={0} max={1} step={0.001} style={{ width: '100%' }} {...pctInput} /></Form.Item>
          ) : (
            <Form.Item name="amount" label="金额（元）"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          )}
          <Form.Item name="enabled" valuePropName="checked" label="启用该费用项"><Checkbox>启用</Checkbox></Form.Item>
          {allowSaveToLibrary && platformId && (
            <Form.Item name="saveToLibrary" valuePropName="checked">
              <Checkbox>
                <Tooltip title="同时把该费用项写回平台费用库（覆盖库中同名项，否则新建），不影响库中其他费用">
                  保存回平台费用库
                </Tooltip>
              </Checkbox>
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}

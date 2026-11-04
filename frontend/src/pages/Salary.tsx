import { useEffect, useState } from 'react';
import {
  Button, Card, DatePicker, Descriptions, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Table, Tabs, Tag,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  batchCopySalary, createEmployee, listEmployees, listPlatforms, listSalary, listSalaryChanges, removeEmployee,
  removeSalary, salarySummary, saveSalary, updateEmployee,
} from '../api';
import { fmtMoney, previousMonth } from '../utils/format';

export default function Salary() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [activeKey, setActiveKey] = useState('entry');
  const [editingSalary, setEditingSalary] = useState<any>(null);
  useEffect(() => {
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);

  return (
    <Tabs
      activeKey={activeKey}
      onChange={setActiveKey}
      items={[
        { key: 'emp', label: '人员管理', children: <Employees platforms={platforms} /> },
        { key: 'entry', label: '工资录入', children: <SalaryEntry platforms={platforms} editingSalary={editingSalary} onClearEdit={() => setEditingSalary(null)} /> },
        { key: 'summary', label: '工资汇总', children: <SalarySummary onEdit={(r) => { setEditingSalary(r); setActiveKey('entry'); }} /> },
      ]}
    />
  );
}

function Employees({ platforms }: { platforms: any[] }) {
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();

  const load = () => { listEmployees().then((d: any) => setList(d)); };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    const v = await form.validateFields();
    if (editing) await updateEmployee(editing.id, v);
    else await createEmployee(v);
    message.success('保存成功');
    setOpen(false);
    load();
  };

  const columns: any[] = [
    { title: '姓名', dataIndex: 'name' },
    { title: '工号', dataIndex: 'employeeNo' },
    {
      title: '负责范围',
      render: (_: any, r: any) => {
        if (r.scopeType === 'all') return <Tag color="blue">全部平台</Tag>;
        if (r.scopeType === 'public') return <Tag>公司公共</Tag>;
        if (r.scopeType === 'specific') {
          const names = (r.platformIds || []).map((id: number) => platforms.find((p) => p.id === id)?.name).filter(Boolean).join('、');
          return names ? <span>{names}</span> : <Tag color="orange">未指定平台</Tag>;
        }
        return <Tag color="orange">未配置</Tag>;
      },
    },
    { title: '状态', dataIndex: 'status', render: (v: number) => (v === 1 ? '在职' : '离职') },
    {
      title: '操作',
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => { setEditing(r); form.setFieldsValue(r); setOpen(true); }}>编辑</a>
          <Popconfirm title="删除？" onConfirm={async () => { await removeEmployee(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="营销人员"
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setOpen(true); }}>新增人员</Button>}
    >
      <Table rowKey="id" columns={columns} dataSource={list} pagination={false} size="middle" />
      <Modal title={editing ? '编辑人员' : '新增人员'} open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="姓名" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="employeeNo" label="工号"><Input /></Form.Item>
          <Form.Item name="scopeType" label="负责范围">
            <Select
              placeholder="请选择"
              options={[
                { value: 'all', label: '全部平台' },
                { value: 'specific', label: '指定平台（可多选）' },
                { value: 'public', label: '公司公共岗位（不绑定销售平台）' },
              ]}
            />
          </Form.Item>
          <Form.Item name="platformIds" label="负责的指定平台（scopeType=指定平台时）">
            <Select mode="multiple" allowClear options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function SalaryEntry({ platforms, editingSalary, onClearEdit }: { platforms: any[]; editingSalary?: any; onClearEdit?: () => void }) {
  const [form] = Form.useForm();
  const [employees, setEmployees] = useState<any[]>([]);
  const [method, setMethod] = useState('sales_ratio');
  const [ratios, setRatios] = useState<Record<number, number>>({});
  useEffect(() => {
    listEmployees().then((d: any) => setEmployees(d));
  }, []);

  // 载入待编辑的工资记录
  useEffect(() => {
    if (!editingSalary) return;
    form.setFieldsValue({
      employeeId: editingSalary.employeeId,
      month: dayjs(editingSalary.month),
      baseSalary: editingSalary.baseSalary,
      commission: editingSalary.commission,
      bonus: editingSalary.bonus,
      insurance: editingSalary.insurance,
      other: editingSalary.other,
    });
    if (editingSalary.allocations?.length) {
      const m = editingSalary.allocations[0].method;
      setMethod(m);
      if (m === 'manual') {
        const r: Record<number, number> = {};
        editingSalary.allocations.forEach((a: any) => { r[a.platformId] = Math.round((a.ratio ?? 0) * 10000) / 100; });
        setRatios(r);
      } else if (m === 'direct') {
        form.setFieldsValue({ targetPlatformId: editingSalary.allocations[0].platformId });
      } else if (m === 'even') {
        form.setFieldsValue({ platformIds: editingSalary.allocations.map((a: any) => a.platformId) });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingSalary]);

  const ratioTotal = platforms.reduce((a, p) => a + (ratios[p.id] ?? 0), 0);

  const submit = async (v: any) => {
    const payload: any = { ...v, month: v.month.format('YYYY-MM'), allocationMethod: method };
    if (method === 'direct') {
      payload.targetPlatformId = v.targetPlatformId;
    } else if (method === 'manual') {
      if (ratioTotal !== 100) {
        message.warning('手动比例合计必须等于 100%');
        return;
      }
      payload.allocations = platforms
        .filter((p) => (ratios[p.id] ?? 0) > 0)
        .map((p) => ({ platformId: p.id, ratio: (ratios[p.id] ?? 0) / 100 }));
    }
    await saveSalary(payload);
    message.success('工资已保存并完成平台分摊');
    form.resetFields();
    setRatios({});
    onClearEdit?.();
  };

  const copyFromPrev = async () => {
    const employeeId = form.getFieldValue('employeeId');
    const month = form.getFieldValue('month');
    if (!employeeId || !month) { message.warning('请先选择人员和月份'); return; }
    const prevMonth = month.subtract(1, 'month').format('YYYY-MM');
    const list: any[] = (await listSalary(prevMonth)) as unknown as any[];
    const rec = list.find((r) => r.employeeId === employeeId);
    if (!rec) { message.info(`无 ${prevMonth} 记录`); return; }
    form.setFieldsValue({ baseSalary: rec.baseSalary, commission: rec.commission, bonus: rec.bonus, insurance: rec.insurance, other: rec.other });
    if (rec.allocations?.length) {
      const m = rec.allocations[0].method;
      setMethod(m);
      if (m === 'manual') {
        const r: Record<number, number> = {};
        rec.allocations.forEach((a: any) => { r[a.platformId] = Math.round((a.ratio ?? 0) * 10000) / 100; });
        setRatios(r);
      } else if (m === 'direct') {
        form.setFieldsValue({ targetPlatformId: rec.allocations[0].platformId });
      } else if (m === 'even') {
        form.setFieldsValue({ platformIds: rec.allocations.map((a: any) => a.platformId) });
      }
    }
    message.success(`已沿用 ${prevMonth} 工资，请检查后保存`);
  };

  return (
    <Card title="工资录入">
      <Form form={form} layout="vertical" onFinish={submit} style={{ maxWidth: 560 }}>
        <Form.Item name="employeeId" label="人员" rules={[{ required: true }]}>
          <Select options={employees.map((e) => ({ value: e.id, label: e.name }))} />
        </Form.Item>
        <Form.Item name="month" label="月份" initialValue={dayjs(previousMonth())} rules={[{ required: true }]}>
          <DatePicker picker="month" allowClear={false} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item>
          <Button onClick={copyFromPrev}>沿用上月</Button>
        </Form.Item>
        <Form.Item name="baseSalary" label="基本工资" initialValue={0}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="commission" label="提成" initialValue={0}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="bonus" label="奖金" initialValue={0}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="insurance" label="社保" initialValue={0}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="other" label="其他" initialValue={0}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>

        <Form.Item label="平台分摊方式">
          <Select
            value={method}
            onChange={setMethod}
            options={[
              { value: 'direct', label: '直接指定平台' },
              { value: 'sales_ratio', label: '全平台按净销售额比例' },
              { value: 'profit_ratio', label: '全平台按贡献毛利比例' },
              { value: 'even', label: '指定平台平均分摊' },
              { value: 'manual', label: '指定平台按自定义比例' },
              { value: 'public', label: '公司公共成本（不分摊到平台）' },
            ]}
          />
        </Form.Item>

        {method === 'direct' && (
          <Form.Item name="targetPlatformId" label="归属平台（100%计入）" rules={[{ required: true, message: '请选择归属平台' }]}>
            <Select options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
        )}

        {method === 'even' && (
          <Form.Item name="platformIds" label="指定分摊的平台">
            <Select mode="multiple" allowClear options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
        )}

        {method === 'public' && (
          <div style={{ color: '#888', marginBottom: 16 }}>该工资作为公司公共成本，不分摊到任何平台。</div>
        )}

        {method === 'manual' && (
          <div style={{ marginBottom: 16 }}>
            {platforms.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ width: 80 }}>{p.name}</span>
                <InputNumber
                  min={0}
                  max={100}
                  style={{ width: 140 }}
                  value={ratios[p.id] ?? 0}
                  onChange={(v) => setRatios((r) => ({ ...r, [p.id]: v || 0 }))}
                  addonAfter="%"
                />
              </div>
            ))}
            <div style={{ color: ratioTotal === 100 ? '#389e0d' : '#cf1322' }}>
              合计 {ratioTotal}%（{ratioTotal === 100 ? '✓ 可保存' : '必须等于 100%'}）
            </div>
          </div>
        )}

        <Button type="primary" htmlType="submit">保存工资</Button>
      </Form>
    </Card>
  );
}

function SalarySummary({ onEdit }: { onEdit: (r: any) => void }) {
  const [month, setMonth] = useState(previousMonth());
  const [summary, setSummary] = useState<any>(null);
  const [list, setList] = useState<any[]>([]);
  const [viewing, setViewing] = useState<any>(null);
  const [changes, setChanges] = useState<any[]>([]);

  const load = () => {
    salarySummary(month).then((d: any) => setSummary(d));
    listSalary(month).then((d: any) => setList(d));
  };
  useEffect(load, [month]);

  const openView = async (r: any) => {
    setViewing(r);
    setChanges((await listSalaryChanges(r.id)) as unknown as any[]);
  };

  const batchCopy = async () => {
    const prevMonth = dayjs(month).subtract(1, 'month').format('YYYY-MM');
    const res: any = await batchCopySalary(prevMonth, month);
    message.success(`已沿用 ${prevMonth}：复制 ${res.copied?.length ?? 0} 人，跳过 ${res.skipped?.length ?? 0} 人`);
    load();
  };

  const columns: any[] = [
    { title: '人员', dataIndex: 'employeeName' },
    { title: '基本工资', dataIndex: 'baseSalary', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '提成', dataIndex: 'commission', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '奖金', dataIndex: 'bonus', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '社保', dataIndex: 'insurance', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '实发', dataIndex: 'total', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '来源', dataIndex: 'source', render: (v: string) => (v ? <Tag>{v}</Tag> : '-') },
    {
      title: '操作',
      width: 160,
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => openView(r)}>查看</a>
          <a onClick={() => onEdit(r)}>编辑</a>
          <Popconfirm title="作废该工资记录？" onConfirm={async () => { await removeSalary(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>作废</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="工资汇总"
      extra={
        <Space>
          <Button onClick={batchCopy}>批量沿用上月</Button>
          <DatePicker
            picker="month"
            value={dayjs(month)}
            allowClear={false}
            onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
          />
        </Space>
      }
    >
      <Table rowKey="id" columns={columns} dataSource={list} pagination={false} size="middle" style={{ marginBottom: 24 }} />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <Card title="按平台分摊" size="small">
          {(summary?.byPlatform ?? []).map((p: any) => (
            <div key={p.platformId} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f0f0f0' }}>
              <span>{p.name}</span>
              <span>{fmtMoney(p.amount)}</span>
            </div>
          ))}
        </Card>
        <Card title="按人员" size="small">
          {(summary?.byEmployee ?? []).map((e: any) => (
            <div key={e.employeeId} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f0f0f0' }}>
              <span>{e.name}</span>
              <span>{fmtMoney(e.total)}</span>
            </div>
          ))}
        </Card>
      </div>

      <Modal
        title={`工资记录 · ${viewing?.employeeName ?? ''} ${viewing?.month ?? ''}`}
        open={!!viewing}
        onCancel={() => setViewing(null)}
        footer={null}
        width={640}
      >
        <Descriptions column={3} size="small" bordered style={{ marginBottom: 16 }}>
          <Descriptions.Item label="基本工资">{fmtMoney(viewing?.baseSalary)}</Descriptions.Item>
          <Descriptions.Item label="提成">{fmtMoney(viewing?.commission)}</Descriptions.Item>
          <Descriptions.Item label="奖金">{fmtMoney(viewing?.bonus)}</Descriptions.Item>
          <Descriptions.Item label="社保">{fmtMoney(viewing?.insurance)}</Descriptions.Item>
          <Descriptions.Item label="实发">{fmtMoney(viewing?.total)}</Descriptions.Item>
          <Descriptions.Item label="来源">{viewing?.source ?? '-'}</Descriptions.Item>
        </Descriptions>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>修改记录</div>
        {changes.length === 0 ? (
          <div style={{ color: '#888' }}>暂无修改记录（首次录入或沿用上月不产生修改日志）。</div>
        ) : (
          <Table
            rowKey="id"
            size="small"
            dataSource={changes}
            pagination={false}
            columns={[
              { title: '修改时间', dataIndex: 'createdAt', render: (v: string) => (v ? String(v).replace('T', ' ').slice(0, 19) : '-') },
              { title: '修改人', dataIndex: 'operatorName', width: 90 },
              { title: '修改前实发', dataIndex: 'beforeTotal', align: 'right', render: (v: number) => fmtMoney(v) },
              { title: '修改后实发', dataIndex: 'afterTotal', align: 'right', render: (v: number) => fmtMoney(v) },
            ]}
          />
        )}
      </Modal>
    </Card>
  );
}

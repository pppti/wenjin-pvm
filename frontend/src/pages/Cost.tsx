import { useEffect, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Table } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { createBaseCost, listBaseCosts, listPlatforms, removeBaseCost, updateBaseCost } from '../api';
import { fmtMoney, currentMonth } from '../utils/format';

export default function Cost() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [platformId, setPlatformId] = useState<number | undefined>();
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<any>({ list: [], totalAmount: 0, total: 0 });
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();

  const load = () => {
    setLoading(true);
    listBaseCosts({ platformId, month, page: 1, pageSize: 100 })
      .then((d: any) => setData(d))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);
  useEffect(load, [platformId, month]);

  const openModal = (row?: any) => {
    setEditing(row ?? null);
    form.setFieldsValue(
      row ? { ...row, month: dayjs(row.month) } : { platformId, month: dayjs(month), amount: 0 },
    );
    setOpen(true);
  };

  const submit = async () => {
    const v = await form.validateFields();
    const payload = { ...v, month: v.month.format('YYYY-MM') };
    if (editing) await updateBaseCost(editing.id, payload);
    else await createBaseCost(payload);
    message.success('保存成功');
    setOpen(false);
    load();
  };

  const columns: any[] = [
    { title: '成本项名称', dataIndex: 'name' },
    { title: '平台', dataIndex: 'platformName' },
    { title: '月份', dataIndex: 'month' },
    { title: '金额', dataIndex: 'amount', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '备注', dataIndex: 'note' },
    {
      title: '操作',
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => openModal(r)}>编辑</a>
          <Popconfirm title="确认删除？" onConfirm={async () => { await removeBaseCost(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Card
        title={`产品基础成本（合计 ￥${fmtMoney(data.totalAmount)}）`}
        extra={
          <Space>
            <Select
              allowClear
              placeholder="平台"
              style={{ width: 140 }}
              value={platformId}
              onChange={setPlatformId}
              options={platforms.map((p) => ({ value: p.id, label: p.name }))}
            />
            <DatePicker
              picker="month"
              value={dayjs(month)}
              allowClear={false}
              onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
              新增成本
            </Button>
          </Space>
        }
      >
        <Table rowKey="id" columns={columns} dataSource={data.list} loading={loading} pagination={false} size="middle" />
      </Card>

      <Modal title={editing ? '编辑成本项' : '新增成本项'} open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="platformId" label="平台" rules={[{ required: true }]}>
            <Select options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="month" label="月份" rules={[{ required: true }]}>
            <DatePicker picker="month" allowClear={false} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="name" label="成本项名称" rules={[{ required: true }]}>
            <Input placeholder="如：进货成本 / 包装成本" />
          </Form.Item>
          <Form.Item name="amount" label="金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Card, Form, Input, InputNumber, message, Modal, Switch, Table } from 'antd';
import { listPlatforms, updatePlatform } from '../api';

export default function PlatformManage() {
  const [list, setList] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();

  const load = () => { listPlatforms().then((d: any) => setList(d)); };
  useEffect(() => { load(); }, []);

  const toggle = async (p: any, status: number) => {
    await updatePlatform(p.id, { status });
    load();
  };

  const submit = async () => {
    const v = await form.validateFields();
    await updatePlatform(editing.id, v);
    message.success('保存成功');
    setEditing(null);
    load();
  };

  const columns: any[] = [
    { title: '平台编码', dataIndex: 'code' },
    { title: '平台名称', dataIndex: 'name' },
    {
      title: '状态',
      dataIndex: 'status',
      render: (v: number, r: any) => <Switch checked={v === 1} onChange={(c) => toggle(r, c ? 1 : 0)} />,
    },
    {
      title: '操作',
      render: (_: any, r: any) => (
        <a onClick={() => { setEditing(r); form.setFieldsValue(r); }}>编辑</a>
      ),
    },
  ];

  return (
    <Card title="平台管理">
      <Table rowKey="id" columns={columns} dataSource={list} pagination={false} size="middle" />
      <Modal title="编辑平台" open={!!editing} onOk={submit} onCancel={() => setEditing(null)}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="平台名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="sortOrder" label="排序"><InputNumber min={0} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

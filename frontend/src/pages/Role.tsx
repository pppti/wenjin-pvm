import { useEffect, useState } from 'react';
import { Button, Card, Checkbox, Form, Input, message, Modal, Popconfirm, Space, Table, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { createRole, listPermissions, listRoles, removeRole, updateRole, updateRolePermissions } from '../api';

export default function Role() {
  const [list, setList] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [permOpen, setPermOpen] = useState(false);
  const [permRole, setPermRole] = useState<any>(null);
  const [checked, setChecked] = useState<number[]>([]);
  const [form] = Form.useForm();

  const load = () => listRoles().then((d: any) => setList(d));
  useEffect(() => {
    load();
    listPermissions().then((d: any) => setPermissions(d));
  }, []);

  const submit = async () => {
    const v = await form.validateFields();
    if (editing) await updateRole(editing.id, v);
    else await createRole(v);
    message.success('保存成功');
    setOpen(false);
    load();
  };

  const openPerm = (role: any) => {
    setPermRole(role);
    setChecked(role.permissionIds || []);
    setPermOpen(true);
  };

  const savePerm = async () => {
    await updateRolePermissions(permRole.id, checked);
    message.success('权限已更新');
    setPermOpen(false);
    load();
  };

  const columns: any[] = [
    { title: '角色编码', dataIndex: 'code' },
    { title: '角色名称', dataIndex: 'name' },
    { title: '说明', dataIndex: 'description' },
    { title: '内置', dataIndex: 'isBuiltin', render: (v: number) => (v === 1 ? <Tag>内置</Tag> : <Tag color="blue">自定义</Tag>) },
    {
      title: '操作',
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => { setEditing(r); form.setFieldsValue(r); setOpen(true); }}>编辑</a>
          <a onClick={() => openPerm(r)}>分配权限</a>
          {r.isBuiltin !== 1 && (
            <Popconfirm title="删除？" onConfirm={async () => { await removeRole(r.id); load(); }}>
              <a style={{ color: '#cf1322' }}>删除</a>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="角色权限管理"
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setOpen(true); }}>新增角色</Button>}
    >
      <Table rowKey="id" columns={columns} dataSource={list} pagination={false} size="middle" />

      <Modal title={editing ? '编辑角色' : '新增角色'} open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="角色编码" rules={[{ required: true }]}>
            <Input disabled={!!editing} placeholder="如 finance_new" />
          </Form.Item>
          <Form.Item name="name" label="角色名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="description" label="说明"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`为「${permRole?.name ?? ''}」分配权限`} open={permOpen} onOk={savePerm} onCancel={() => setPermOpen(false)} width={720}>
        <Checkbox.Group
          value={checked}
          onChange={(v: any) => setChecked(v)}
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}
        >
          {permissions.map((p) => (
            <Checkbox key={p.id} value={p.id}>
              {p.name} <span style={{ color: '#999', fontSize: 12 }}>({p.code})</span>
            </Checkbox>
          ))}
        </Checkbox.Group>
      </Modal>
    </Card>
  );
}

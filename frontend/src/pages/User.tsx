import { useEffect, useState } from 'react';
import { Button, Card, Form, Input, message, Modal, Popconfirm, Select, Space, Table, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { createUser, listPlatforms, listRoles, listUsers, removeUser, resetPassword, updateUser } from '../api';

export default function User() {
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [roles, setRoles] = useState<any[]>([]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();

  const load = (p = page) => {
    listUsers({ page: p, pageSize: 20 }).then((d: any) => {
      setList(d.list);
      setTotal(d.total);
    });
  };

  useEffect(() => {
    listRoles().then((d: any) => setRoles(d));
    listPlatforms().then((d: any) => setPlatforms(d));
  }, []);
  useEffect(() => load(), [page]);

  const submit = async () => {
    const v = await form.validateFields();
    if (editing) await updateUser(editing.id, v);
    else await createUser(v);
    message.success('保存成功');
    setOpen(false);
    load();
  };

  const doResetPassword = (id: number) => {
    Modal.confirm({
      title: '重置密码',
      content: <Input.Password id="reset-pwd" placeholder="新密码" />,
      onOk: async () => {
        const pwd = (document.getElementById('reset-pwd') as HTMLInputElement)?.value;
        await resetPassword(id, pwd);
        message.success('密码已重置');
      },
    });
  };

  const columns: any[] = [
    { title: '用户名', dataIndex: 'username' },
    { title: '姓名', dataIndex: 'realName' },
    { title: '手机号', dataIndex: 'phone' },
    { title: '角色', dataIndex: 'roleName' },
    { title: '状态', dataIndex: 'status', render: (v: number) => (v === 1 ? <Tag color="green">正常</Tag> : <Tag color="red">禁用</Tag>) },
    {
      title: '操作',
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => { setEditing(r); form.setFieldsValue(r); setOpen(true); }}>编辑</a>
          <a onClick={() => doResetPassword(r.id)}>重置密码</a>
          <Popconfirm title="确认删除？" onConfirm={async () => { await removeUser(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="用户管理"
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setOpen(true); }}>新增用户</Button>}
    >
      <Table
        rowKey="id"
        columns={columns}
        dataSource={list}
        pagination={{ total, current: page, pageSize: 20, onChange: setPage }}
        size="middle"
      />
      <Modal title={editing ? '编辑用户' : '新增用户'} open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical">
          {!editing && (
            <Form.Item name="username" label="用户名" rules={[{ required: true, min: 3 }]}><Input /></Form.Item>
          )}
          {!editing && (
            <Form.Item name="password" label="初始密码" rules={[{ required: true, min: 6 }]}><Input.Password /></Form.Item>
          )}
          <Form.Item name="realName" label="姓名"><Input /></Form.Item>
          <Form.Item name="phone" label="手机号"><Input /></Form.Item>
          <Form.Item name="email" label="邮箱"><Input /></Form.Item>
          <Form.Item name="roleId" label="角色">
            <Select options={roles.map((r) => ({ value: r.id, label: r.name }))} />
          </Form.Item>
          <Form.Item name="platformIds" label="平台授权">
            <Select mode="multiple" options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          {editing && (
            <Form.Item name="status" label="状态">
              <Select options={[{ value: 1, label: '正常' }, { value: 0, label: '禁用' }]} />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </Card>
  );
}

import { useEffect, useState } from 'react';
import { Card, Table, Tabs, Tag } from 'antd';
import { listLoginLogs, listOperationLogs } from '../api';

function OperationLogs() {
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  useEffect(() => {
    listOperationLogs({ page, pageSize: 20 }).then((d: any) => {
      setList(d.list);
      setTotal(d.total);
    });
  }, [page]);

  const columns: any[] = [
    { title: '用户', dataIndex: 'userId' },
    { title: '模块', dataIndex: 'module' },
    { title: '操作', dataIndex: 'action' },
    { title: 'IP', dataIndex: 'ip' },
    { title: '时间', dataIndex: 'createdAt', render: (v: string) => v?.slice(0, 19).replace('T', ' ') },
  ];

  return <Table rowKey="id" columns={columns} dataSource={list} pagination={{ total, current: page, onChange: setPage }} size="small" />;
}

function LoginLogs() {
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  useEffect(() => {
    listLoginLogs({ page, pageSize: 20 }).then((d: any) => {
      setList(d.list);
      setTotal(d.total);
    });
  }, [page]);

  const columns: any[] = [
    { title: '用户名', dataIndex: 'username' },
    { title: '状态', dataIndex: 'status', render: (v: string) => (v === 'success' ? <Tag color="green">成功</Tag> : <Tag color="red">失败</Tag>) },
    { title: '信息', dataIndex: 'message' },
    { title: 'IP', dataIndex: 'ip' },
    { title: '时间', dataIndex: 'createdAt', render: (v: string) => v?.slice(0, 19).replace('T', ' ') },
  ];

  return <Table rowKey="id" columns={columns} dataSource={list} pagination={{ total, current: page, onChange: setPage }} size="small" />;
}

export default function Log() {
  return (
    <Card title="日志">
      <Tabs
        items={[
          { key: 'op', label: '操作日志', children: <OperationLogs /> },
          { key: 'login', label: '登录日志', children: <LoginLogs /> },
        ]}
      />
    </Card>
  );
}

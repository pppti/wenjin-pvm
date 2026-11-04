import { useEffect, useState } from 'react';
import { Button, Card, Input, message, Popconfirm, Select, Space, Table, Tag } from 'antd';
import { listExpenseRules, listPlatforms, removeExpenseRule, saveExpenseRule } from '../api';

const CATEGORY_TEXT: Record<string, { label: string; color: string }> = {
  ad: { label: '投流费用', color: 'blue' },
  logistics: { label: '物流费用', color: 'cyan' },
  other: { label: '其他费用', color: 'purple' },
  withdrawal: { label: '提现', color: 'orange' },
  refund: { label: '退款', color: 'red' },
};

export default function ExpenseRules() {
  const [rules, setRules] = useState<any[]>([]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [category, setCategory] = useState('ad');
  const [keyword, setKeyword] = useState('');
  const [platformId, setPlatformId] = useState<number | undefined>();

  const load = () => {
    listExpenseRules().then((d: any) => setRules(d));
  };
  useEffect(() => {
    load();
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);

  const add = async () => {
    if (!keyword.trim()) {
      message.warning('请输入关键词');
      return;
    }
    await saveExpenseRule({ category, keyword: keyword.trim(), platformId });
    message.success('规则已添加');
    setKeyword('');
    load();
  };

  const columns: any[] = [
    {
      title: '归类',
      dataIndex: 'category',
      width: 130,
      render: (v: string) => {
        const c = CATEGORY_TEXT[v] || { label: v, color: 'default' };
        return <Tag color={c.color}>{c.label}</Tag>;
      },
    },
    {
      title: '平台',
      dataIndex: 'platformId',
      width: 110,
      render: (v: number) => (v ? platforms.find((p) => p.id === v)?.name ?? v : '通用'),
    },
    { title: '关键词 / 类型值', dataIndex: 'keyword' },
    {
      title: '操作',
      width: 90,
      render: (_: any, r: any) => (
        <Popconfirm
          title="删除这条规则？"
          onConfirm={async () => {
            await removeExpenseRule(r.id);
            load();
          }}
        >
          <a style={{ color: '#cf1322' }}>删除</a>
        </Popconfirm>
      ),
    },
  ];

  return (
    <Card title="自定义支出分类规则（按平台）">
      <p style={{ color: '#888' }}>
        给每个支出类别添加关键词/类型值，可指定「归属平台」（不选=通用）。上传账单时，系统会优先按该平台的规则归类。
      </p>
      <Space style={{ marginBottom: 16 }} wrap>
        <span>归类到：</span>
        <Select
          value={category}
          style={{ width: 130 }}
          onChange={setCategory}
          options={Object.entries(CATEGORY_TEXT).map(([k, v]) => ({ value: k, label: v.label }))}
        />
        <Select
          allowClear
          placeholder="归属平台（不选=通用）"
          style={{ width: 170 }}
          value={platformId}
          onChange={setPlatformId}
          options={platforms.map((p) => ({ value: p.id, label: p.name }))}
        />
        <Input
          value={keyword}
          style={{ width: 240 }}
          placeholder="关键词，如：千川 / 技术服务费"
          onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={add}
        />
        <Button type="primary" onClick={add}>
          添加规则
        </Button>
      </Space>
      <Table rowKey="id" columns={columns} dataSource={rules} pagination={false} size="middle" />
    </Card>
  );
}

import { useEffect, useState } from 'react';
import { Button, Card, Input, message, Modal, Popconfirm, Select, Space, Table, Tabs, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import {
  listCategoryRules, listFinanceCategories, listPlatforms, listStandardCategories,
  removeFinanceCategory, saveCategoryRule, saveFinanceCategory, toggleCategoryRule,
} from '../api';

const ROLLUP_TEXT: Record<string, string> = {
  revenue: '销售收入',
  refund: '退款',
  ad: '投流费用',
  logistics: '物流费用',
  other: '其他费用',
  withdrawal: '提现',
};

export default function FinanceCategories() {
  return (
    <Tabs
      defaultActiveKey="categories"
      items={[
        { key: 'categories', label: '财务类目', children: <CategoryTree /> },
        { key: 'rules', label: '分类规则（版本）', children: <CategoryRules /> },
      ]}
    />
  );
}

function CategoryTree() {
  const [cats, setCats] = useState<any[]>([]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [parentId, setParentId] = useState<number | undefined>();
  const [platformId, setPlatformId] = useState<number | undefined>();
  const [name, setName] = useState('');
  const [type, setType] = useState('expense');
  const [rollup, setRollup] = useState<string | undefined>();

  const load = () => {
    listFinanceCategories().then((d: any) => setCats(d));
  };
  useEffect(() => {
    load();
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);

  const openAdd = (parent?: any) => {
    setParentId(parent?.id);
    setPlatformId(parent?.platformId ?? undefined);
    setType(parent?.type ?? 'expense');
    setRollup(undefined);
    setName('');
    setOpen(true);
  };

  const submit = async () => {
    if (!name.trim()) {
      message.warning('请输入类目名');
      return;
    }
    await saveFinanceCategory({ platformId, parentId, name: name.trim(), type, rollup: rollup || null });
    message.success('类目已添加');
    setOpen(false);
    load();
  };

  const columns: any[] = [
    { title: '类目名', dataIndex: 'name', render: (v: string, r: any) => <span style={{ paddingLeft: (r.level - 1) * 24 }}>{v}</span> },
    { title: '层级', dataIndex: 'level', width: 70, render: (v: number) => (v === 1 ? '一级' : v === 2 ? '二级' : `${v}级`) },
    { title: '类型', dataIndex: 'type', width: 90, render: (v: string) => (v === 'income' ? <Tag color="green">收入</Tag> : v === 'non_pnl' ? <Tag>非损益</Tag> : <Tag color="red">支出</Tag>) },
    { title: '归集到', dataIndex: 'rollup', width: 120, render: (v: string) => (v ? ROLLUP_TEXT[v] : '-') },
    { title: '平台', dataIndex: 'platformId', width: 110, render: (v: number) => (v ? platforms.find((p) => p.id === v)?.name ?? v : '通用') },
    {
      title: '操作',
      width: 170,
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => openAdd(r)}>加子类目</a>
          <Popconfirm title="删除该类目及其子类目？" onConfirm={async () => { await removeFinanceCategory(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card title="财务类目（收入/支出 → 二级 → 三级）" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => openAdd()}>加一级类目</Button>}>
      <p style={{ color: '#888' }}>一级类目是「收入 / 支出」；二级类目是「投流 / 物流 / 其他 / 提现 / 退款」等，可继续加三级。叶子类目需指定「归集到」哪个标准项，利润计算才会汇总进去。</p>
      <Table rowKey="id" columns={columns} dataSource={cats} pagination={false} size="middle" />
      <Modal title="新增类目" open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Input placeholder="类目名，如：快递费 / 技术服务费" value={name} onChange={(e) => setName(e.target.value)} />
          <Select allowClear placeholder="归属平台（不选=通用）" style={{ width: '100%' }} value={platformId} onChange={setPlatformId} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          <Select value={type} style={{ width: '100%' }} onChange={setType} options={[{ value: 'expense', label: '支出' }, { value: 'income', label: '收入' }, { value: 'non_pnl', label: '非损益（提现/转账等）' }]} />
          <Select allowClear placeholder="归集到（叶子类目必选）" style={{ width: '100%' }} value={rollup} onChange={setRollup} options={Object.entries(ROLLUP_TEXT).map(([k, v]) => ({ value: k, label: v }))} />
        </Space>
      </Modal>
    </Card>
  );
}

function CategoryRules() {
  const [list, setList] = useState<any[]>([]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({ platformId: null, fileType: null, rawType: null, keywordPattern: null, direction: null, categoryCode: undefined, priority: 100 });

  const load = () => listCategoryRules().then((d: any) => setList(d));
  useEffect(() => {
    load();
    listPlatforms().then((p: any) => setPlatforms(p));
    listStandardCategories().then((d: any) => setCategories(d));
  }, []);

  const openEdit = (r?: any) => {
    setEditing(r ?? null);
    setForm(r ? {
      platformId: r.platformId ?? null,
      fileType: r.fileType ?? null,
      rawType: r.rawType ?? null,
      keywordPattern: r.keywordPattern ?? null,
      direction: r.direction ?? null,
      categoryCode: r.categoryCode,
      priority: r.priority,
    } : { platformId: null, fileType: null, rawType: null, keywordPattern: null, direction: null, categoryCode: undefined, priority: 100 });
    setOpen(true);
  };

  const submit = async () => {
    if (!form.categoryCode) { message.warning('请选择映射类目'); return; }
    await saveCategoryRule({ id: editing?.id, ...form });
    message.success(editing ? '规则已更新（生成新版本，旧版本保留）' : '规则已新增');
    setOpen(false);
    load();
  };

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  return (
    <Card title="分类规则（原始项目 → 标准类目，带版本历史）" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => openEdit()}>新增规则</Button>}>
      <p style={{ color: '#888' }}>
        多条规则命中时取优先级最高（数值越小越优先）且当前生效的一条；无法识别的支出进入待确认。
        编辑规则会关闭旧版本并生成新版本（version+1），历史流水仍记录当时的规则版本，已关账月份不受影响。
      </p>
      <Table
        rowKey="id"
        size="small"
        dataSource={list}
        pagination={{ pageSize: 30 }}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: '优先级', dataIndex: 'priority', width: 70, align: 'right' },
          { title: '平台', dataIndex: 'platformName', width: 90 },
          { title: '原始类型', dataIndex: 'rawType', width: 110, render: (v: any) => v || '-' },
          { title: '关键词/正则', dataIndex: 'keywordPattern', ellipsis: true, render: (v: any) => v || '-' },
          { title: '方向', dataIndex: 'direction', width: 70, render: (v: any) => (v === 'income' ? '收入' : v === 'expense' ? '支出' : '不限') },
          { title: '映射类目', dataIndex: 'categoryName', width: 150 },
          { title: '版本', dataIndex: 'version', width: 60, align: 'right' },
          { title: '生效', width: 100, render: (_: any, r: any) => (r.effective ? <Tag color="green">生效中</Tag> : <Tag>已失效</Tag>) },
          { title: '启用', dataIndex: 'enabled', width: 70, render: (v: number, r: any) => <a onClick={async () => { await toggleCategoryRule(r.id, v === 1 ? 0 : 1); load(); }}>{v === 1 ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>}</a> },
          { title: '操作', width: 80, render: (_: any, r: any) => <a onClick={() => openEdit(r)}>编辑(新版本)</a> },
        ]}
      />
      <Modal title={editing ? `编辑规则（当前 v${editing.version}，保存生成 v${editing.version + 1}）` : '新增规则'} open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Select allowClear placeholder="平台（不选=通用）" style={{ width: '100%' }} value={form.platformId} onChange={(v) => set('platformId', v)} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          <Input placeholder="原始类型（精确，如 在线寄件费）" value={form.rawType ?? ''} onChange={(e) => set('rawType', e.target.value || null)} />
          <Input placeholder="关键词/正则（如 申诉补回|退款.*退分账）" value={form.keywordPattern ?? ''} onChange={(e) => set('keywordPattern', e.target.value || null)} />
          <Select allowClear placeholder="方向（不选=不限）" style={{ width: '100%' }} value={form.direction} onChange={(v) => set('direction', v)} options={[{ value: 'income', label: '收入' }, { value: 'expense', label: '支出' }]} />
          <Select placeholder="映射到标准类目" style={{ width: '100%' }} value={form.categoryCode} onChange={(v) => set('categoryCode', v)} options={categories.map((c) => ({ value: c.code, label: `${c.l1} / ${c.l2}` }))} />
          <Input type="number" placeholder="优先级（越小越优先，默认 100）" value={form.priority} onChange={(e) => set('priority', Number(e.target.value) || 100)} />
        </Space>
      </Modal>
    </Card>
  );
}

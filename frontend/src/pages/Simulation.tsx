import { useEffect, useState } from 'react';
import {
  Button, Card, DatePicker, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Table, Tabs, Tag,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  calcSimulation, createProduct, createRule, getEffectiveFeeTemplates, listFeeTemplates, listPlatforms, listProducts, listRules,
  listSimulations, listSkuPrices, mergeProducts, moveProductSku, removeFeeTemplate, removeProduct, removeProductSku, removeRule,
  saveFeeTemplate, saveProductSku, saveSkuPrice, setProductSkuStatus, updateProduct, updateRule,
} from '../api';
import { fmtMoney, fmtPercent } from '../utils/format';
import AlertTag from '../components/AlertTag';
import FeeItemsEditor, { FeeItem } from '../components/FeeItemsEditor';

export default function Simulation() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  useEffect(() => {
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);

  return (
    <Tabs
      defaultActiveKey="calc"
      items={[
        { key: 'calc', label: '新建测算', children: <Calc platforms={platforms} /> },
        { key: 'rules', label: '方案模板（可选）', children: <Rules platforms={platforms} /> },
        { key: 'products', label: '产品资料', children: <Products platforms={platforms} /> },
        { key: 'fees', label: '平台长期费用库', children: <FeeTemplates platforms={platforms} /> },
        { key: 'history', label: '测算历史', children: <History /> },
      ]}
    />
  );
}

function Products({ platforms }: { platforms: any[] }) {
  const [list, setList] = useState<any[]>([]);
  const [prodOpen, setProdOpen] = useState(false);
  const [prodEditing, setProdEditing] = useState<any>(null);
  const [prodForm] = Form.useForm();
  const [skuOpen, setSkuOpen] = useState(false);
  const [skuProduct, setSkuProduct] = useState<any>(null);
  const [skuEditing, setSkuEditing] = useState<any>(null);
  const [skuForm] = Form.useForm();
  const [moveSku, setMoveSku] = useState<any>(null); // 拆分的规格
  const [mergeSource, setMergeSource] = useState<any>(null); // 合并的源产品
  const [targetId, setTargetId] = useState<number | undefined>();
  const [priceOpen, setPriceOpen] = useState(false);
  const [priceSku, setPriceSku] = useState<any>(null);
  const [priceForm] = Form.useForm();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);

  const load = () => { listProducts().then((d: any) => setList(d)); };
  useEffect(() => { load(); }, []);

  const submitProduct = async () => {
    const v = await prodForm.validateFields();
    if (prodEditing) await updateProduct(prodEditing.id, v);
    else await createProduct(v);
    message.success('保存成功');
    setProdOpen(false);
    load();
  };

  const openSku = (product: any, spec?: any) => {
    setSkuProduct(product);
    setSkuEditing(spec ?? null);
    if (spec) skuForm.setFieldsValue(spec);
    else skuForm.resetFields();
    skuForm.setFieldsValue({ conversionFactor: spec?.conversionFactor ?? 1 });
    setSkuOpen(true);
  };

  const submitSku = async () => {
    const v = await skuForm.validateFields();
    await saveProductSku(skuProduct.id, v);
    message.success('规格已保存');
    setSkuOpen(false);
    load();
  };

  const doMoveSku = async () => {
    if (!targetId) { message.warning('请选择目标产品'); return; }
    await moveProductSku(moveSku.id, targetId);
    message.success('规格已移动（拆分）');
    setMoveSku(null);
    setTargetId(undefined);
    load();
  };

  const doMerge = async () => {
    if (!targetId) { message.warning('请选择目标产品'); return; }
    await mergeProducts(mergeSource.id, targetId);
    message.success('产品已合并（源产品停用）');
    setMergeSource(null);
    setTargetId(undefined);
    load();
  };

  const openPrice = (s: any) => {
    setPriceSku(s);
    priceForm.setFieldsValue({
      effectiveFrom: dayjs(),
      price: s.price ?? 0,
      cost: s.cost ?? 0,
      packingCost: s.packingCost ?? 0,
      processingFee: s.processingFee ?? 0,
    });
    setPriceOpen(true);
  };

  const submitPrice = async () => {
    const v = await priceForm.validateFields();
    // 迁移处理：若旧产品成本已包含加工费，保存时先从产品成本中拆出加工费，避免重复计算
    const processingFee = v.processingFee ?? 0;
    const cost = v.costIncludesProcessing === 'yes' ? Math.max(0, (v.cost ?? 0) - processingFee) : (v.cost ?? 0);
    await saveSkuPrice(priceSku.id, { ...v, cost, effectiveFrom: v.effectiveFrom.format('YYYY-MM-DD') });
    message.success(v.costIncludesProcessing === 'yes' ? '已从产品成本中拆出加工费并保存新版本' : '价格/成本新版本已保存（不影响生效日期之前的历史）');
    setPriceOpen(false);
    load();
  };

  const openHistory = async (s: any) => {
    setPriceSku(s);
    setHistoryList((await listSkuPrices(s.id)) as unknown as any[]);
    setHistoryOpen(true);
  };

  const skuColumns: any[] = [
    { title: '规格SKU', dataIndex: 'sku' },
    { title: '规格名称', dataIndex: 'name', render: (v: any) => v || '-' },
    { title: '换算系数', dataIndex: 'conversionFactor', align: 'right', render: (v: number) => `×${v}` },
    { title: '成本', dataIndex: 'cost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '加工费', dataIndex: 'processingFee', align: 'right', render: (v: number) => fmtMoney(v ?? 0) },
    { title: '包材', dataIndex: 'packingCost', align: 'right', render: (v: number) => fmtMoney(v ?? 0) },
    { title: '售价', dataIndex: 'price', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '状态', dataIndex: 'status', width: 70, render: (v: number) => (v === 0 ? <Tag>已停用</Tag> : <Tag color="green">启用</Tag>) },
    {
      title: '操作',
      width: 320,
      render: (_: any, s: any) => (
        <Space>
          <a onClick={() => openSku(skuProduct, s)}>编辑</a>
          <a onClick={() => openPrice(s)}>价格/成本</a>
          <a onClick={() => openHistory(s)}>历史</a>
          <a onClick={async () => { await setProductSkuStatus(s.id, s.status === 1 ? 0 : 1); load(); }}>
            {s.status === 1 ? '停用' : '启用'}
          </a>
          <a onClick={() => { setMoveSku(s); setTargetId(undefined); }}>移动到产品</a>
          <Popconfirm title="彻底删除规格？（仅无业务数据时）" onConfirm={async () => { await removeProductSku(s.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const columns: any[] = [
    { title: '产品编码', dataIndex: 'code', width: 100, render: (v: any) => v || '-' },
    { title: '产品名称', dataIndex: 'name' },
    { title: '规格数', width: 80, align: 'right', render: (_: any, r: any) => r.skus?.length ?? 0 },
    { title: '状态', dataIndex: 'status', width: 70, render: (v: number) => (v === 0 ? <Tag>已停用</Tag> : <Tag color="green">启用</Tag>) },
    {
      title: '操作',
      width: 280,
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => openSku(r)}>加规格</a>
          <a onClick={() => { setProdEditing(r); prodForm.setFieldsValue(r); setProdOpen(true); }}>编辑</a>
          <a onClick={() => { setMergeSource(r); setTargetId(undefined); }}>合并到产品</a>
          <Popconfirm title="删除产品及其规格？" onConfirm={async () => { await removeProduct(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="产品与规格"
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => { setProdEditing(null); prodForm.resetFields(); setProdOpen(true); }}>新增产品</Button>}
    >
      <Table
        rowKey="id"
        columns={columns}
        dataSource={list}
        pagination={false}
        size="middle"
        expandable={{
          expandedRowRender: (r: any) => (
            <div onClick={() => setSkuProduct(r)}>
              <Table rowKey="id" columns={skuColumns} dataSource={r.skus ?? []} pagination={false} size="small" />
            </div>
          ),
        }}
      />
      <Modal title={prodEditing ? '编辑产品' : '新增产品'} open={prodOpen} onOk={submitProduct} onCancel={() => setProdOpen(false)}>
        <Form form={prodForm} layout="vertical">
          <Form.Item name="code" label="产品编码（可选，如 XRZ）"><Input placeholder="如：XRZ" /></Form.Item>
          <Form.Item name="name" label="产品名称" rules={[{ required: true }]}><Input placeholder="如：如知仙人掌面膜" /></Form.Item>
        </Form>
      </Modal>
      <Modal title={skuEditing ? '编辑规格' : '新增规格'} open={skuOpen} onOk={submitSku} onCancel={() => setSkuOpen(false)}>
        <Form form={skuForm} layout="vertical">
          <Form.Item name="sku" label="规格SKU" rules={[{ required: true }]}><Input placeholder="如：XRZ-01" /></Form.Item>
          <Form.Item name="name" label="规格名称"><Input placeholder="如：1盒装" /></Form.Item>
          <Form.Item name="conversionFactor" label="换算系数（1个规格 = N 个基础单位）"><InputNumber min={1} precision={0} style={{ width: '100%' }} /></Form.Item>
        </Form>
        <div style={{ color: '#888' }}>售价/成本/包材请在「价格/成本」中按生效日期维护，修改不会覆盖过去月份。</div>
      </Modal>

      <Modal title={`价格/成本 · ${priceSku?.sku ?? ''}`} open={priceOpen} onOk={submitPrice} onCancel={() => setPriceOpen(false)}>
        <Form form={priceForm} layout="vertical">
          <Form.Item name="effectiveFrom" label="生效日期（新价格从该日起生效，之前月份不变）" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} onChange={(d: Dayjs | null) => d && priceForm.setFieldValue('effectiveFrom', d)} />
          </Form.Item>
          <Form.Item name="price" label="标准售价"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="cost" label="产品成本"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="processingFee" label="加工费"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="packingCost" label="包材成本"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="costIncludesProcessing" label="当前产品成本是否已包含加工费？" initialValue="no">
            <Select options={[
              { value: 'no', label: '不包含：加工费直接叠加' },
              { value: 'yes', label: '已包含：保存时自动从产品成本中拆出加工费' },
            ]} />
          </Form.Item>
        </Form>
        <div style={{ color: '#888', fontSize: 12 }}>完整商品成本 = 产品成本 + 加工费 + 包材成本。若原产品成本已含加工费，选「已包含」后保存会自动拆分，避免重复计算。</div>
      </Modal>

      <Modal title={`价格/成本历史 · ${priceSku?.sku ?? ''}`} open={historyOpen} onCancel={() => setHistoryOpen(false)} footer={null} width={760}>
        <Table
          rowKey="id"
          size="small"
          dataSource={historyList}
          pagination={false}
          columns={[
            { title: '生效日期', dataIndex: 'effectiveFrom', width: 110 },
            { title: '失效日期', dataIndex: 'effectiveTo', width: 110, render: (v: any) => v || '至今' },
            { title: '平台', dataIndex: 'platformName', width: 90 },
            { title: '售价', dataIndex: 'price', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
            { title: '产品成本', dataIndex: 'cost', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '包材成本', dataIndex: 'packingCost', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => (v === '已失效' ? <Tag>已失效</Tag> : <Tag color="green">生效中</Tag>) },
          ]}
        />
      </Modal>

      <Modal
        title={`拆分规格「${moveSku?.sku ?? ''}」到另一个产品`}
        open={!!moveSku}
        onOk={doMoveSku}
        onCancel={() => { setMoveSku(null); setTargetId(undefined); }}
      >
        <Select
          style={{ width: '100%' }}
          placeholder="选择目标产品"
          value={targetId}
          onChange={setTargetId}
          options={list.filter((p) => p.id !== skuProduct?.id).map((p) => ({ value: p.id, label: p.name }))}
        />
      </Modal>

      <Modal
        title={`合并「${mergeSource?.name ?? ''}」到另一个产品（源产品将停用）`}
        open={!!mergeSource}
        onOk={doMerge}
        onCancel={() => { setMergeSource(null); setTargetId(undefined); }}
      >
        <Select
          style={{ width: '100%' }}
          placeholder="选择目标产品"
          value={targetId}
          onChange={setTargetId}
          options={list.filter((p) => p.id !== mergeSource?.id).map((p) => ({ value: p.id, label: p.name }))}
        />
      </Modal>
    </Card>
  );
}

function Rules({ platforms }: { platforms: any[] }) {
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const [feeItems, setFeeItems] = useState<any[]>([]);
  const platformId = Form.useWatch('platformId', form);
  const isTmall = platforms.find((p) => p.id === platformId)?.code === 'tmall';

  const load = () => { listRules().then((d: any) => setList(d)); };
  useEffect(() => { load(); }, []);

  // 新建模板：选择平台后自动带入该平台当前生效的费用库（按名称去重，不覆盖已手动新增的项）
  useEffect(() => {
    if (!open || editing || !platformId) return;
    getEffectiveFeeTemplates(platformId).then((eff: any) => {
      setFeeItems((prev) => {
        const existing = new Set(prev.map((x) => (x.name ?? '').trim()));
        const added = (eff as unknown as any[]).filter((t) => t.name && !existing.has(String(t.name).trim()))
          .map((t) => ({ name: t.name, calcType: t.calcType, rate: Number(t.rate), amount: Number(t.amount), base: t.base, enabled: t.enabled ?? 1, source: '平台费用库' }));
        return added.length ? [...prev, ...added] : prev;
      });
    });
  }, [platformId, open, editing]);

  const setRuleForm = (r: any) => {
    const ex = r?.extra ?? {};
    form.setFieldsValue({
      ...r,
      followCoupon: ex.tmall?.followCoupon ?? 0,
      fullReductionAmount: ex.tmall?.fullReductionAmount ?? 0,
      fullReductionThreshold: ex.tmall?.fullReductionThreshold ?? 0,
      taobaoCoinsRate: ex.tmall?.taobaoCoinsRate ?? 0,
      installmentRate: ex.tmall?.installmentRate ?? 0,
      pointsRate: ex.tmall?.pointsRate ?? 0,
      yitaoRate: ex.tmall?.yitaoRate ?? 0,
      baseSoftwareRate: ex.tmall?.baseSoftwareRate ?? 0,
      growthServiceFee: ex.tmall?.growthServiceFee ?? 0,
    });
    setFeeItems((r?.extra?.feeItems as any[]) ?? []);
  };

  const submit = async () => {
    const v = await form.validateFields();
    const payload: any = { ...v };
    const extra: any = {};
    if (isTmall) {
      extra.tmall = {
        followCoupon: v.followCoupon ?? 0,
        fullReductionAmount: v.fullReductionAmount ?? 0,
        fullReductionThreshold: v.fullReductionThreshold ?? 0,
        taobaoCoinsRate: v.taobaoCoinsRate ?? 0,
        installmentRate: v.installmentRate ?? 0,
        pointsRate: v.pointsRate ?? 0,
        yitaoRate: v.yitaoRate ?? 0,
        baseSoftwareRate: v.baseSoftwareRate ?? 0,
        growthServiceFee: v.growthServiceFee ?? 0,
      };
    }
    if (feeItems.length) extra.feeItems = feeItems;
    payload.extra = Object.keys(extra).length ? extra : null;
    if (editing) await updateRule(editing.id, payload);
    else await createRule(payload);
    message.success('保存成功');
    setOpen(false);
    load();
  };

  const columns: any[] = [
    { title: '规则名称', dataIndex: 'name' },
    { title: '平台', dataIndex: 'platformName' },
    { title: '费用项', render: (_: any, r: any) => (r.extra?.feeItems?.length ?? 0) },
    { title: '投流率', dataIndex: 'adRate', render: (v: number) => fmtPercent(v) },
    { title: '单件物流费', dataIndex: 'logisticsFee', render: (v: number) => fmtMoney(v) },
    { title: '折扣', dataIndex: 'discount', render: (v: number) => fmtPercent(v) },
    {
      title: '操作',
      render: (_: any, r: any) => (
        <Space>
          <a onClick={() => { setEditing(r); setRuleForm(r); setOpen(true); }}>编辑</a>
          <Popconfirm title="删除？" onConfirm={async () => { await removeRule(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>删除</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="方案模板（可选）"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditing(null);
            form.resetFields();
            form.setFieldsValue({ adRate: 0, logisticsFee: 0, discount: 1, otherFee: 0, shopCoupon: 0, platformCoupon: 0, platformSubsidyRate: 0, giftCost: 0, packingFee: 0 });
            setFeeItems([]);
            setOpen(true);
          }}
        >
          新增模板
        </Button>
      }
    >
      <div style={{ color: '#888', marginBottom: 12 }}>
        用于保存活动折扣、店铺券、满减、补贴、赠品、投流和临时费用。平台长期费用请从「平台长期费用库」带入，避免重复设置。
      </div>
      <Table rowKey="id" columns={columns} dataSource={list} pagination={false} size="middle" />
      <Modal title={editing ? '编辑模板' : '新增模板'} open={open} onOk={submit} onCancel={() => setOpen(false)} width={760}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="模板名称" rules={[{ required: true }]}><Input placeholder="如：天猫常规活动" /></Form.Item>
          <Form.Item name="platformId" label="平台" rules={[{ required: true }]}>
            <Select options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <FeeItemsEditor value={feeItems} onChange={setFeeItems} platformId={platformId} allowSaveToLibrary />
          <Form.Item name="adRate" label="投流费率（0~1）"><InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="logisticsFee" label="单件物流费"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="discount" label="活动折扣（0~1，1=原价）"><InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} /></Form.Item>

          {isTmall && (
            <>
              <div style={{ color: '#888', marginBottom: 8 }}>天猫公式专属参数</div>
              <Form.Item name="followCoupon" label="关注券（每件，元）"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
              <Form.Item name="fullReductionAmount" label="满减额度（元）"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
              <Form.Item name="fullReductionThreshold" label="满减门槛（元）"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
              <Form.Item name="taobaoCoinsRate" label="淘金币抵扣率（按标价）"><InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} {...pctInput} /></Form.Item>
              <Form.Item name="installmentRate" label="分期服务费率"><InputNumber min={0} max={1} step={0.001} style={{ width: '100%' }} {...pctInput} /></Form.Item>
              <Form.Item name="pointsRate" label="天猫积分率"><InputNumber min={0} max={1} step={0.001} style={{ width: '100%' }} {...pctInput} /></Form.Item>
              <Form.Item name="yitaoRate" label="一淘返现率"><InputNumber min={0} max={1} step={0.001} style={{ width: '100%' }} {...pctInput} /></Form.Item>
              <Form.Item name="baseSoftwareRate" label="基础软件服务费率"><InputNumber min={0} max={1} step={0.001} style={{ width: '100%' }} {...pctInput} /></Form.Item>
              <Form.Item name="growthServiceFee" label="成长服务费（每件，元）"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
            </>
          )}

          <Form.Item name="otherFee" label="单件其他费用"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="shopCoupon" label="店铺券"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="platformCoupon" label="平台券"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="platformSubsidyRate" label="平台补贴率（0~1）"><InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="giftCost" label="单件赠品成本"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="packingFee" label="单件包材费"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

const pctInput = {
  formatter: (v: any) => (v != null ? `${(v * 100).toFixed(2)}%` : ''),
  parser: (v: any) => Number(String(v || '').replace('%', '')) / 100,
};

function Calc({ platforms }: { platforms: any[] }) {
  const [form] = Form.useForm();
  const [products, setProducts] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([{ skuId: undefined, quantity: 1 }]);
  const [feeItems, setFeeItems] = useState<FeeItem[]>([]);
  const [result, setResult] = useState<any>(null);
  const platformId = Form.useWatch('platformId', form);
  const ruleId = Form.useWatch('ruleId', form);
  const isTmall = platforms.find((p) => p.id === platformId)?.code === 'tmall';
  const skus = products.flatMap((p: any) => (p.skus ?? []).map((s: any) => ({ ...s, productName: p.name })));

  useEffect(() => {
    listProducts().then((d: any) => setProducts(d));
    listRules().then((d: any) => setRules(d));
  }, []);

  // 费用项：选了方案模板→用模板 feeItems（无则带出该平台费用库）；否则按所选平台带出费用库
  useEffect(() => {
    const load = async () => {
      if (ruleId) {
        const r = rules.find((x) => x.id === ruleId);
        const saved = (r?.extra?.feeItems as FeeItem[]) ?? [];
        if (saved.length) { setFeeItems(saved); return; }
        if (r?.platformId) {
          const eff = (await getEffectiveFeeTemplates(r.platformId)) as unknown as any[];
          setFeeItems(eff.map((t) => ({ name: t.name, calcType: t.calcType, rate: Number(t.rate), amount: Number(t.amount), base: t.base, enabled: t.enabled ?? 1, source: '平台费用库' })));
          return;
        }
        setFeeItems([]);
        return;
      }
      if (platformId) {
        const eff = (await getEffectiveFeeTemplates(platformId)) as unknown as any[];
        setFeeItems(eff.map((t) => ({ name: t.name, calcType: t.calcType, rate: Number(t.rate), amount: Number(t.amount), base: t.base, enabled: t.enabled ?? 1, source: '平台费用库' })));
        return;
      }
      setFeeItems([]);
    };
    load();
  }, [platformId, ruleId, rules]);

  const run = async () => {
    const v = await form.validateFields();
    const res: any = await calcSimulation({ ...v, items, feeItems });
    setResult(res);
  };

  const stepColumns: any[] = [
    { title: '步骤', dataIndex: 'label', width: 140 },
    { title: '计算式', dataIndex: 'formula' },
    {
      title: '金额',
      dataIndex: 'value',
      align: 'right',
      width: 110,
      render: (v: number | null, r: any) =>
        v == null ? '-' : r.type === 'rate' ? fmtPercent(v) : fmtMoney(v),
    },
  ];

  const feeColumns: any[] = [
    { title: '费用名称', dataIndex: 'name' },
    { title: '类型', dataIndex: 'calcType', width: 120, render: (v: string) => (v?.includes('percent') ? '比例' : v === 'per_order' ? '每单' : v === 'per_item' ? '每件' : '一次性') },
    { title: '计算基数', dataIndex: 'baseLabel', width: 100 },
    { title: '基数金额', dataIndex: 'baseAmount', width: 110, align: 'right', render: (v: number, r: any) => (r.calcType?.includes('percent') ? fmtMoney(v) : v) },
    { title: '费率/金额', width: 110, align: 'right', render: (_: any, r: any) => (r.calcType?.includes('percent') ? fmtPercent(r.rate) : fmtMoney(r.amount)) },
    { title: '扣费金额', dataIndex: 'fee', width: 110, align: 'right', render: (v: number) => fmtMoney(v) },
  ];

  const resultColumns: any[] = isTmall
    ? [
        { title: '产品', dataIndex: 'productName' },
        { title: '数量', dataIndex: 'quantity', align: 'right' },
        { title: '标价', dataIndex: 'tagPrice', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '买家实付', dataIndex: 'buyerPay', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '平台扣费', dataIndex: 'platformFees', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '实际到手', dataIndex: 'netIncome', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '到手率', dataIndex: 'receivedRate', render: (v: number | null) => (v != null ? fmtPercent(v) : '-') },
        { title: '销售毛利', dataIndex: 'salesGross', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '贡献毛利', dataIndex: 'contribution', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '贡献毛利率', dataIndex: 'contributionMargin', render: (v: number) => fmtPercent(v) },
      ]
    : [
        { title: '产品', dataIndex: 'productName' },
        { title: '数量', dataIndex: 'quantity', align: 'right' },
        { title: '标价', dataIndex: 'tagPrice', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '买家实付', dataIndex: 'buyerPay', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '平台扣费', dataIndex: 'platformFees', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '实际到手', dataIndex: 'netIncome', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '销售毛利', dataIndex: 'salesGross', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '贡献毛利', dataIndex: 'contribution', align: 'right', render: (v: number) => fmtMoney(v) },
        { title: '贡献毛利率', dataIndex: 'contributionMargin', render: (v: number) => fmtPercent(v) },
      ];

  return (
    <Card title="执行测算（选择平台后填写参数，实时出结果）">
      <Form form={form} layout="vertical" style={{ marginBottom: 16 }}>
        <Space wrap align="start" size={16}>
          <Form.Item name="name" label="活动名称"><Input placeholder="可选，如：双11预热" style={{ width: 160 }} /></Form.Item>
          <Form.Item name="platformId" label="平台" rules={[{ required: true }]}>
            <Select style={{ width: 140 }} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="ruleId" label="方案模板（可选）">
            <Select
              style={{ width: 200 }}
              allowClear
              options={rules.map((r) => ({ value: r.id, label: `${r.platformName}·${r.name}` }))}
              onChange={(id) => {
                if (!id) return;
                const r = rules.find((x) => x.id === id);
                if (!r) return;
                const ex = r.extra?.tmall ?? {};
                form.setFieldsValue({
                  platformId: r.platformId,
                  discount: r.discount,
                  commissionRate: r.commissionRate,
                  logisticsFee: r.logisticsFee,
                  adRate: r.adRate,
                  followCoupon: ex.followCoupon ?? 0,
                  fullReductionAmount: ex.fullReductionAmount ?? 0,
                  fullReductionThreshold: ex.fullReductionThreshold ?? 0,
                  taobaoCoinsRate: ex.taobaoCoinsRate ?? 0,
                  installmentRate: ex.installmentRate ?? 0,
                  pointsRate: ex.pointsRate ?? 0,
                  yitaoRate: ex.yitaoRate ?? 0,
                  baseSoftwareRate: ex.baseSoftwareRate ?? 0,
                  growthServiceFee: ex.growthServiceFee ?? 0,
                });
              }}
            />
          </Form.Item>
        </Space>

        {isTmall && (
          <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, padding: '12px 16px', marginBottom: 16, background: '#fafafa' }}>
            <div style={{ fontWeight: 600, marginBottom: 12 }}>天猫公式参数（标价 → 折后 → 券 → 满减 → 淘金币 → 买家实付 → 平台费 → 实际到手）</div>
            <Space wrap>
              <Form.Item name="discount" label="大促折扣" initialValue={0.85}><InputNumber min={0} max={1} step={0.05} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="followCoupon" label="关注券(元)" initialValue={0}><InputNumber min={0} precision={2} style={{ width: 100 }} /></Form.Item>
              <Form.Item name="fullReductionAmount" label="满减额度(元)" initialValue={0}><InputNumber min={0} precision={2} style={{ width: 100 }} /></Form.Item>
              <Form.Item name="fullReductionThreshold" label="满减门槛(元)" initialValue={0}><InputNumber min={0} precision={2} style={{ width: 100 }} /></Form.Item>
              <Form.Item name="taobaoCoinsRate" label="淘金币率" initialValue={0}><InputNumber min={0} max={1} step={0.01} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="commissionRate" label="天猫佣金率" initialValue={0.04}><InputNumber min={0} max={1} step={0.01} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="installmentRate" label="分期服务费率" initialValue={0.018}><InputNumber min={0} max={1} step={0.001} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="pointsRate" label="天猫积分率" initialValue={0.005}><InputNumber min={0} max={1} step={0.001} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="yitaoRate" label="一淘返现率" initialValue={0.015}><InputNumber min={0} max={1} step={0.001} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="baseSoftwareRate" label="基础软件服务费率" initialValue={0.006}><InputNumber min={0} max={1} step={0.001} style={{ width: 100 }} {...pctInput} /></Form.Item>
              <Form.Item name="growthServiceFee" label="成长服务费(元)" initialValue={0}><InputNumber min={0} precision={2} style={{ width: 100 }} /></Form.Item>
              <Form.Item name="logisticsFee" label="单件物流费(元)" initialValue={0}><InputNumber min={0} precision={2} style={{ width: 100 }} /></Form.Item>
              <Form.Item name="adRate" label="投流率" initialValue={0}><InputNumber min={0} max={1} step={0.01} style={{ width: 100 }} {...pctInput} /></Form.Item>
            </Space>
          </div>
        )}

        <FeeItemsEditor value={feeItems} onChange={setFeeItems} platformId={platformId} />
      </Form>

      <Table
        rowKey={(_, i) => String(i)}
        dataSource={items}
        pagination={false}
        size="small"
        style={{ marginBottom: 16 }}
        columns={[
          {
            title: '产品/规格',
            render: (_: any, r: any, i: number) => (
              <Select
                style={{ width: 260 }}
                placeholder="选择规格"
                value={r.skuId}
                onChange={(v) => setItems((arr) => arr.map((x, idx) => (idx === i ? { ...x, skuId: v } : x)))}
                options={skus.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}${s.name ? ' ' + s.name : ''}` }))}
              />
            ),
          },
          {
            title: '数量',
            width: 120,
            render: (_: any, r: any, i: number) => (
              <InputNumber
                min={1}
                value={r.quantity}
                onChange={(v) => setItems((arr) => arr.map((x, idx) => (idx === i ? { ...x, quantity: v || 1 } : x)))}
              />
            ),
          },
          {
            title: '操作',
            width: 80,
            render: (_: any, _r: any, i: number) => (
              <a style={{ color: '#cf1322' }} onClick={() => setItems((arr) => arr.filter((_, idx) => idx !== i))}>
                删除
              </a>
            ),
          },
        ]}
      />
      <Space>
        <Button onClick={() => setItems((arr) => [...arr, { skuId: undefined, quantity: 1 }])}>添加规格</Button>
        <Button type="primary" onClick={run}>执行测算</Button>
      </Space>

      {result && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 12 }}>
            <Tag color="blue">{result.formula === 'tmall' ? '天猫公式' : '通用公式'}</Tag>
            <Tag>{result.feeSource === 'calc' ? '费用·本次测算' : result.feeSource === 'rule' ? '费用·方案模板' : '费用·平台费用库'}</Tag>
            预计总到手 ￥{fmtMoney(result.totalNetIncome)} ｜ 总销售毛利 ￥{fmtMoney(result.totalSalesGross)} ｜
            总贡献毛利 ￥{fmtMoney(result.totalContribution)} ｜ 贡献毛利率 {fmtPercent(result.contributionMargin)} ｜{' '}
            <AlertTag level={result.alertLevel} />
          </div>
          <Table
            rowKey="skuId"
            columns={resultColumns}
            dataSource={result.items}
            pagination={false}
            size="small"
            expandable={{
              expandedRowRender: (r: any) => (
                <div>
                  {r.feeDetails?.length ? (
                    <Table rowKey={(x) => x.name} columns={feeColumns} dataSource={r.feeDetails} pagination={false} size="small" title={() => '平台费用明细'} />
                  ) : null}
                  {r.detail?.steps ? (
                    <Table rowKey="label" columns={stepColumns} dataSource={r.detail.steps} pagination={false} size="small" title={() => '计算过程'} />
                  ) : null}
                </div>
              ),
            }}
          />
        </Card>
      )}
    </Card>
  );
}

function History() {
  const [list, setList] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  useEffect(() => {
    listSimulations().then((d: any) => setList(d));
  }, []);

  const columns: any[] = [
    { title: '名称', dataIndex: 'name' },
    { title: '平台', dataIndex: 'platformName' },
    { title: '总收入', dataIndex: 'totalRevenue', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '总毛利', dataIndex: 'totalGrossProfit', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '毛利率', dataIndex: 'totalGrossMargin', render: (v: number) => fmtPercent(v) },
    { title: '警戒', dataIndex: 'alertLevel', render: (v: string) => <AlertTag level={v} /> },
    { title: '时间', dataIndex: 'createdAt', render: (v: string) => v?.slice(0, 10) },
  ];

  return (
    <Card title="测算历史">
      <Table rowKey="id" columns={columns} dataSource={list} pagination={{ pageSize: 10 }} size="middle" />
    </Card>
  );
}

function FeeTemplates({ platforms }: { platforms: any[] }) {
  const [platformId, setPlatformId] = useState<number | undefined>();
  const [list, setList] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();

  const load = () => {
    listFeeTemplates(platformId).then((d: any) => setList(d));
  };
  useEffect(load, [platformId]);

  const openForm = (r?: any) => {
    setEditing(r ?? null);
    form.setFieldsValue(r ?? { platformId, calcType: 'percent_trade', enabled: 1 });
    setOpen(true);
  };

  const submit = async () => {
    const v = await form.validateFields();
    await saveFeeTemplate({ id: editing?.id, platformId: v.platformId, ...v, enabled: v.enabled ? 1 : 0 });
    message.success('已保存');
    setOpen(false);
    setEditing(null);
    load();
  };

  const CALC_TYPES = [
    { value: 'percent_trade', label: '按成交金额百分比' },
    { value: 'percent_paid', label: '按实付金额百分比' },
    { value: 'per_order', label: '每单固定金额' },
    { value: 'per_item', label: '每件固定金额' },
    { value: 'fixed', label: '一次性固定费用' },
    { value: 'manual', label: '手工输入金额' },
  ];

  return (
    <Card
      title="平台长期费用库（活动测算自动带出，可单次临时调整）"
      extra={<Button type="primary" onClick={() => openForm()}>新增费用项</Button>}
    >
      <div style={{ color: '#888', marginBottom: 12 }}>
        用于维护平台长期收取的佣金、技术服务费、支付手续费等。新建活动测算时可一键带入，并允许对本次活动临时调整。
      </div>
      <Space style={{ marginBottom: 12 }}>
        <span>平台：</span>
        <Select allowClear style={{ width: 160 }} placeholder="全部平台" value={platformId} onChange={setPlatformId} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
      </Space>
      <Table
        rowKey="id"
        size="middle"
        dataSource={list}
        pagination={false}
        columns={[
          { title: '平台', dataIndex: 'platformName', width: 90 },
          { title: '费用名称', dataIndex: 'name' },
          { title: '计算类型', dataIndex: 'calcType', width: 150, render: (v: string) => CALC_TYPES.find((c) => c.value === v)?.label ?? v },
          { title: '费率/金额', width: 120, align: 'right', render: (_: any, r: any) => (r.calcType.includes('percent') ? `${(r.rate * 100).toFixed(2)}%` : fmtMoney(r.amount)) },
          { title: '生效日期', dataIndex: 'effectiveFrom', width: 110, render: (v: any) => v || '-' },
          { title: '失效日期', dataIndex: 'effectiveTo', width: 110, render: (v: any) => v || '-' },
          { title: '启用', dataIndex: 'enabled', width: 70, render: (v: number) => (v === 1 ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>) },
          {
            title: '操作',
            width: 120,
            render: (_: any, r: any) => (
              <Space>
                <a onClick={() => openForm(r)}>编辑</a>
                <Popconfirm title="删除？" onConfirm={async () => { await removeFeeTemplate(r.id); load(); }}><a style={{ color: '#cf1322' }}>删除</a></Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      <Modal title={editing?.id ? '编辑费用项' : '新增费用项'} open={open} onOk={submit} onCancel={() => { setOpen(false); setEditing(null); }}>
        <Form form={form} layout="vertical">
          <Form.Item name="platformId" label="平台" rules={[{ required: true }]}>
            <Select options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="name" label="费用名称" rules={[{ required: true }]}><Input placeholder="如 平台佣金 / 技术服务费" /></Form.Item>
          <Form.Item name="calcType" label="计算类型" rules={[{ required: true }]}>
            <Select options={CALC_TYPES} />
          </Form.Item>
          <Form.Item name="rate" label="费率（百分比类型，0~1）" initialValue={0}><InputNumber min={0} max={1} step={0.001} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="amount" label="固定金额（每单/每件/一次性/手工）" initialValue={0}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="effectiveFrom" label="生效日期"><Input placeholder="YYYY-MM-DD，留空=立即生效" /></Form.Item>
          <Form.Item name="effectiveTo" label="失效日期"><Input placeholder="YYYY-MM-DD，留空=长期有效" /></Form.Item>
          <Form.Item name="note" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

import { useEffect, useState } from 'react';
import {
  Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tabs, Tag, Upload, message,
} from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  getProductModel, ignoreSkuAlias, listPlatforms, listProducts, listSkuAliases,
  listUnmappedSkus, listUnmappedProducts, removeSkuAlias, saveProductAlias, saveProductStandard, saveSkuAlias, suggestSkuAliases,
  getPmResults, listPmOrders, editPmOrder, voidPmOrder, recoverPmOrder, uploadPmOrders, uploadPmAd, confirmPmNoAd,
  getProductFinancial, listPmAdCosts, editPmAdCost, voidPmAdCost, recoverPmAdCost,
} from '../api';
import { previousMonth, fmtMoney, fmtPercent } from '../utils/format';
import AlertTag from '../components/AlertTag';

const pct = {
  formatter: (v: any) => (v != null ? `${(v * 100).toFixed(2)}%` : ''),
  parser: (v: any) => Number(String(v || '0').replace('%', '')) / 100,
};

export default function ProductProfit() {
  return (
    <Tabs
      defaultActiveKey="monthly"
      items={[
        { key: 'monthly', label: '产品月度经营测算', children: <MonthlyPerformance /> },
      ]}
    />
  );
}

function ProductModel() {
  const [list, setList] = useState<any[]>([]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const [viewDate, setViewDate] = useState<Dayjs | null>(null);

  const load = () => {
    getProductModel(viewDate ? viewDate.format('YYYY-MM-DD') : undefined).then((d: any) => setList(d));
  };
  useEffect(() => {
    load();
    listPlatforms().then((p: any) => setPlatforms(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewDate]);

  const openEdit = (r: any) => {
    setEditing(r);
    form.setFieldsValue({
      platformId: r.platformId,
      merchantCoupon: r.merchantCoupon,
      platformFeeRate: r.platformFeeRate,
      logisticsFee: r.logisticsFee,
      adRate: r.adRate,
      adCost: r.adCost,
    });
    setOpen(true);
  };

  const submit = async () => {
    const v = await form.validateFields();
    await saveProductStandard(editing.skuId, v);
    message.success('标准模型已保存');
    setOpen(false);
    load();
  };

  const columns: any[] = [
    { title: '产品', dataIndex: 'name', fixed: 'left', width: 120 },
    { title: '规格SKU', dataIndex: 'sku', width: 90, render: (v: string) => v || '-' },
    { title: '规格', dataIndex: 'spec', width: 80, render: (v: string) => v || '-' },
    { title: '换算', dataIndex: 'conversionFactor', width: 60, align: 'right', render: (v: number) => `×${v}` },
    { title: '平台', dataIndex: 'platformName', width: 80 },
    { title: '标准售价', dataIndex: 'price', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '产品成本', dataIndex: 'cost', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '包材成本', dataIndex: 'packingCost', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '商家优惠', dataIndex: 'merchantCoupon', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '平台扣费', dataIndex: 'platformFee', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '物流费', dataIndex: 'logisticsFee', align: 'right', width: 80, render: (v: number) => fmtMoney(v) },
    { title: '投流成本', dataIndex: 'adCost', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '标准到手', dataIndex: 'netIncome', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    { title: '销售毛利', dataIndex: 'salesGross', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    { title: '贡献毛利', dataIndex: 'contribution', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    { title: '销售毛利率', dataIndex: 'salesGrossMargin', width: 100, render: (v: number | null) => (v != null ? fmtPercent(v) : '-') },
    { title: '贡献毛利率', dataIndex: 'contributionMargin', width: 100, render: (v: number | null) => (v != null ? fmtPercent(v) : '-') },
    { title: '保本售价', dataIndex: 'breakEvenPrice', align: 'right', width: 100, render: (v: number | null) => (v != null ? fmtMoney(v) : '-') },
    { title: '保本ROAS', dataIndex: 'breakEvenRoas', align: 'right', width: 90, render: (v: number | null) => (v != null ? v.toFixed(2) : '-') },
    {
      title: '操作',
      fixed: 'right',
      width: 90,
      render: (_: any, r: any) => <a onClick={() => openEdit(r)}>编辑标准</a>,
    },
  ];

  return (
    <Card
      title="单品利润模型（标准单位经济）"
      extra={
        <Space>
          <span style={{ color: '#888' }}>查看日期：</span>
          <DatePicker
            value={viewDate}
            onChange={(d) => setViewDate(d)}
            placeholder="今天"
            allowClear
            style={{ width: 160 }}
          />
        </Space>
      }
    >
      <p style={{ color: '#888' }}>
        每个产品按平台分别维护一套标准模型：标准到手 = 售价 − 商家优惠 − 平台扣费；销售毛利 = 到手 − 产品成本 − 包材；
        贡献毛利 = 销售毛利 − 物流 − 投流。默认显示今天生效的售价/成本/包材，可选「查看日期」看历史版本。
        成本/包材/售价请在「活动利润测算 → 产品资料」维护，平台费率在这里「编辑标准」。
      </p>
      <Table
        rowKey={(r: any) => `${r.skuId}_${r.platformId ?? 'all'}`}
        columns={columns}
        dataSource={list}
        pagination={false}
        size="middle"
        scroll={{ x: 'max-content' }}
      />
      <Modal title="编辑标准模型（按平台）" open={open} onOk={submit} onCancel={() => setOpen(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="platformId" label="平台（不选=通用默认）">
            <Select
              allowClear
              placeholder="通用默认"
              options={platforms.map((p) => ({ value: p.id, label: p.name }))}
            />
          </Form.Item>
          <Form.Item name="merchantCoupon" label="商家承担优惠（每件）" initialValue={0}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="platformFeeRate" label="预计平台扣费率（按售价，0~1）" initialValue={0}>
            <InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} {...pct} />
          </Form.Item>
          <Form.Item name="logisticsFee" label="预计单件物流/操作费" initialValue={0}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="adRate" label="目标投流率（按售价，0~1）" initialValue={0}>
            <InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} {...pct} />
          </Form.Item>
          <Form.Item name="adCost" label="预计单件投流成本（>0 优先于投流率）" initialValue={0}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function MonthlyPerformance() {
  const [month, setMonth] = useState(previousMonth());
  const [data, setData] = useState<any>({ month, platforms: [] });
  const [loading, setLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [caliber, setCaliber] = useState<'order' | 'financial'>('order');
  const [finData, setFinData] = useState<any>({ platforms: [] });
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [filterProduct, setFilterProduct] = useState<number | undefined>();
  const [filterSku, setFilterSku] = useState<string | undefined>();

  const load = () => {
    setLoading(true);
    getPmResults(month).then((d: any) => setData(d)).catch(() => undefined).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [month]);
  useEffect(() => { if (caliber === 'financial') getProductFinancial(month).then((d: any) => setFinData(d)).catch(() => undefined); }, [month, caliber]);
  useEffect(() => { listPlatforms().then((p: any) => setPlatforms(p)); listProducts().then((p: any) => setProducts(p)); }, []);

  const adStatusMeta: Record<string, { label: string; color: string }> = {
    has_ad: { label: '有投流', color: 'green' },
    no_ad: { label: '已确认无投流', color: 'green' },
    unconfirmed: { label: '待确认', color: 'orange' },
    not_applicable: { label: '无销售', color: 'default' },
  };

  const productColumns: any[] = [
    { title: '产品大类', dataIndex: 'productName' },
    { title: '平台数', dataIndex: 'platformCount', align: 'right' },
    { title: '订单数', dataIndex: 'orderCount', align: 'right' },
    { title: '成交订单金额', dataIndex: 'salesAmount', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '销量', dataIndex: 'quantity', align: 'right' },
    { title: '退货订单量', dataIndex: 'refundOrderCount', align: 'right' },
    { title: '退货率', dataIndex: 'refundRate', align: 'right', render: (v: number) => fmtPercent(v) },
    { title: '投流费用', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '投流率', dataIndex: 'adRate', align: 'right', render: (v: number | null, r: any) => (v != null ? fmtPercent(v) : (r.salesAmount > 0 ? '无投流' : '不可计算')) },
  ];

  const platformColumns = (productId: number | null, productName: string): any[] => [
    { title: '平台', dataIndex: 'platformName' },
    { title: '订单数', dataIndex: 'orderCount', align: 'right' },
    { title: '成交订单金额', dataIndex: 'salesAmount', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '销量', dataIndex: 'quantity', align: 'right' },
    { title: '退货订单量', dataIndex: 'refundOrderCount', align: 'right' },
    { title: '退货率', dataIndex: 'refundRate', align: 'right', render: (v: number) => fmtPercent(v) },
    { title: '投流费用', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '投流成交额', dataIndex: 'adSalesAmount', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '投流费率', dataIndex: 'adRate', align: 'right', render: (v: number | null) => (v != null ? fmtPercent(v) : '-') },
    { title: '估算ROAS', dataIndex: 'roas', align: 'right', render: (v: number | null) => (v != null ? v.toFixed(2) : '—') },
    { title: '每件投流成本', dataIndex: 'adPerUnit', align: 'right', render: (v: number | null) => (v != null ? fmtMoney(v) : '不可计算') },
    { title: '投流状态', dataIndex: 'adStatus', render: (v: string) => { const m = adStatusMeta[v]; return m ? <Tag color={m.color}>{m.label}</Tag> : '-'; } },
    { title: '平均成交额', dataIndex: 'avgOrderValue', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '操作', render: (_: any, p: any) => <a onClick={() => setDetail({ platformId: p.platformId, productId, productName })}>订单明细</a> },
  ];

  const skuColumns: any[] = [
    { title: '规格', dataIndex: 'specName', width: 120 },
    { title: 'SKU编码', dataIndex: 'skuCode', width: 110, render: (v: string) => v || '—' },
    { title: '换算系数', dataIndex: 'conversionFactor', align: 'right', width: 80 },
    { title: '平台数', dataIndex: 'platforms', align: 'right', width: 70, render: (v: any[]) => v.length },
    { title: '订单数', dataIndex: 'orderCount', align: 'right' },
    { title: '成交订单金额', dataIndex: 'salesAmount', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '销量', dataIndex: 'quantity', align: 'right' },
    { title: '退货订单量', dataIndex: 'refundOrderCount', align: 'right' },
    { title: '退货率', dataIndex: 'refundRate', align: 'right', render: (v: number) => fmtPercent(v) },
    { title: '投流费用', dataIndex: 'adCost', align: 'right', render: (v: number) => fmtMoney(v) },
    { title: '投流率', dataIndex: 'adRate', align: 'right', render: (v: number | null) => (v != null ? fmtPercent(v) : '-') },
  ];

  const displayProducts = (data.products ?? []).filter((p: any) => filterProduct == null || p.productId === filterProduct);

  return (
    <Card
      title="产品月度经营测算（按月 · 平台 · 产品大类）"
      extra={
        <Space wrap>
          <span style={{ color: '#888' }}>口径</span>
          <Select size="small" style={{ width: 120 }} value={caliber} onChange={setCaliber} options={[
            { value: 'financial', label: '财务入账' },
            { value: 'order', label: '订单经营' },
          ]} />
          {caliber === 'order' && <Select size="small" allowClear showSearch optionFilterProp="label" placeholder="全部产品" style={{ width: 150 }} value={filterProduct} onChange={(v) => setFilterProduct(v ?? undefined)} options={products.map((p) => ({ value: p.id, label: p.name }))} />}
          {caliber === 'order' && <Select size="small" allowClear showSearch optionFilterProp="label" placeholder="全部规格" style={{ width: 150 }} value={filterSku} onChange={(v) => setFilterSku(v ?? undefined)} options={Array.from(new Set((data.products ?? []).flatMap((p: any) => (p.skus ?? []).map((s: any) => s.skuCode).filter(Boolean)))).map((c) => ({ value: c as string, label: c as string }))} />}
          {caliber === 'order' && <Button icon={<UploadOutlined />} type="primary" onClick={() => setUploadOpen(true)}>月度经营数据上传</Button>}
          {caliber === 'order' && <Button onClick={() => setAdModalOpen(true)}>投流明细</Button>}
          <DatePicker picker="month" value={dayjs(month)} allowClear={false} onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))} />
        </Space>
      }
    >
      {caliber === 'order' ? (
        <>
          <p style={{ color: '#888' }}>
            订单经营口径（独立数据域）：只使用本模块上传的「当月聚水潭订单 + 各平台投流报表」，与总看板/平台数据/销售对账/短周期完全隔离。
            层级：月份 → 产品大类 → 平台 → 聚水潭订单明细。投流无订单级归因，投流成交额取「产品整体成交额」；估算 ROAS 不代表广告归因。
            总投流率 = 全部有效投流费 ÷ 全部产品销售额（销售额采用本模块聚水潭订单口径）。
          </p>
          {data.total && (
            <div style={{ background: '#fafafa', padding: '12px 16px', borderRadius: 6, marginBottom: 12, display: 'flex', gap: 48, flexWrap: 'wrap' }}>
              <div><div style={{ color: '#888', fontSize: 12 }}>全部产品总投流费</div><div style={{ fontSize: 18, fontWeight: 600 }}>{fmtMoney(data.total.adCost)}</div></div>
              <div><div style={{ color: '#888', fontSize: 12 }}>全部产品销售额</div><div style={{ fontSize: 18, fontWeight: 600 }}>{fmtMoney(data.total.salesAmount)}</div></div>
              <div><div style={{ color: '#888', fontSize: 12 }}>总投流率</div><div style={{ fontSize: 18, fontWeight: 600, color: '#cf1322' }}>{data.total.adRate != null ? fmtPercent(data.total.adRate) : (data.total.salesAmount > 0 ? '无投流' : '不可计算')}</div></div>
            </div>
          )}
          {(data.products ?? []).some((p: any) => p.productId == null) && (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="有商品未映射到标准产品，其销量/销售额挂在「待确认/未映射」下。请到「数据上传 → SKU 别名映射」把商品名或款号归到对应产品。" />
          )}
          <Table
            rowKey={(r) => `${r.productId ?? 'unmapped'}`}
            columns={productColumns}
            dataSource={displayProducts}
            loading={loading}
            pagination={false}
            expandable={{
              expandedRowRender: (r: any) => {
                const skus = (r.skus ?? []).filter((s: any) => filterSku == null || s.skuCode === filterSku);
                return (
                  <Table
                    rowKey={(s: any) => `${s.skuId ?? 'null'}`}
                    columns={skuColumns}
                    dataSource={skus}
                    pagination={false}
                    size="small"
                    expandable={{
                      expandedRowRender: (s: any) => (
                        <Table rowKey="platformId" columns={platformColumns(r.productId, r.productName)} dataSource={s.platforms ?? []} pagination={false} size="small" />
                      ),
                    }}
                  />
                );
              },
            }}
          />
          <UploadModal open={uploadOpen} month={month} platforms={platforms} onClose={() => { setUploadOpen(false); load(); }} />
          {detail && <OrderDetailModal month={month} detail={detail} platforms={platforms} products={products} onClose={() => { setDetail(null); load(); }} />}
          {adModalOpen && <AdCostModal month={month} platforms={platforms} products={products} onClose={() => { setAdModalOpen(false); load(); }} />}
        </>
      ) : (
        <>
          <p style={{ color: '#888' }}>
            财务入账口径：把平台已确认净销售额（销售对账确认值）按逐单桥接分配到标准产品；无法精确归产品的平台补贴/未匹配金额按已匹配产品占比分摊，
            每个平台的产品财务净销售额合计与平台正式净销售额闭合（尾差 ≤0.01）。
          </p>
          <Table
            rowKey="platformId"
            columns={[
              { title: '平台', dataIndex: 'platformName' },
              { title: '平台正式净销售额', dataIndex: 'confirmedNet', align: 'right', render: (v: number) => fmtMoney(v) },
              { title: '产品数', dataIndex: 'productCount', align: 'right' },
              { title: '闭合', dataIndex: 'closed', width: 120, render: (v: boolean, r: any) => (v ? <Tag color="green">已闭合</Tag> : <Tag color="red">未闭合（尾差 {r.tailDiff}）</Tag>) },
            ]}
            dataSource={finData.platforms ?? []}
            loading={loading}
            pagination={false}
            expandable={{
              expandedRowRender: (r: any) => (
                <Table rowKey="productId" dataSource={r.products ?? []} pagination={false} size="small" columns={[
                  { title: '产品', dataIndex: 'productName' },
                  { title: '产品财务净销售额', dataIndex: 'financialNet', align: 'right', render: (v: number) => fmtMoney(v) },
                ]} />
              ),
            }}
          />
        </>
      )}
    </Card>
  );
}

function UploadModal({ open, month, platforms, onClose }: { open: boolean; month: string; platforms: any[]; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [adPlatform, setAdPlatform] = useState<number | undefined>();
  const [noAdPlatform, setNoAdPlatform] = useState<number | undefined>();
  const [busy, setBusy] = useState(false);

  const doOrders = (file: File) => {
    setBusy(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('month', month);
    fd.append('note', note);
    uploadPmOrders(fd).then((d: any) => {
      if (d.duplicate) message.warning(d.message);
      else message.success(`聚水潭订单导入完成：新增 ${d.added} / 更新 ${d.updated} / 未变 ${d.unchanged} / 未映射 ${d.unmapped}`);
      onClose();
    }).catch(() => message.error('上传失败')).finally(() => setBusy(false));
  };
  const doAd = (file: File) => {
    if (!adPlatform) { message.warning('请选择平台'); return; }
    setBusy(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('month', month);
    fd.append('platformId', String(adPlatform));
    fd.append('note', note);
    uploadPmAd(fd).then((d: any) => {
      if (d.duplicate) message.warning(d.message);
      else message.success(`投流导入完成：${d.imported} 条，金额 ${d.totalAmount}`);
      onClose();
    }).catch(() => message.error('上传失败')).finally(() => setBusy(false));
  };

  return (
    <Modal title={`月度经营数据上传 · ${month}`} open={open} onCancel={onClose} footer={null} width={560}>
      <Tabs
        items={[
          {
            key: 'orders', label: '聚水潭订单',
            children: (
              <div>
                <p style={{ color: '#888' }}>上传当月聚水潭订单文件（每月 1 份，按内容指纹去重）。统计月份：{month}</p>
                <Input style={{ marginBottom: 12 }} placeholder="批次备注（可选）" value={note} onChange={(e) => setNote(e.target.value)} />
                <Upload beforeUpload={(f) => { doOrders(f); return false; }} maxCount={1} accept=".xlsx,.xls,.csv">
                  <Button icon={<UploadOutlined />} loading={busy}>选择聚水潭订单文件</Button>
                </Upload>
              </div>
            ),
          },
          {
            key: 'ad', label: '平台投流报表',
            children: (
              <div>
                <p style={{ color: '#888' }}>各平台投流报表（必须指定平台，同平台同月只保留最新批次）。</p>
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Select style={{ width: 240 }} placeholder="选择平台（必填）" value={adPlatform} onChange={setAdPlatform} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
                  <Upload beforeUpload={(f) => { doAd(f); return false; }} maxCount={1} accept=".xlsx,.xls,.csv">
                    <Button icon={<UploadOutlined />} loading={busy}>选择投流报表文件</Button>
                  </Upload>
                </Space>
              </div>
            ),
          },
          {
            key: 'noad', label: '确认无投流',
            children: (
              <div>
                <p style={{ color: '#888' }}>标记某平台当月无投流（有投流数据时不要确认）。</p>
                <Space>
                  <Select style={{ width: 240 }} placeholder="选择平台" value={noAdPlatform} onChange={setNoAdPlatform} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
                  <Button type="primary" onClick={async () => { if (!noAdPlatform) { message.warning('请选择平台'); return; } await confirmPmNoAd({ month, platformId: noAdPlatform }); message.success('已确认无投流'); onClose(); }}>确认无投流</Button>
                </Space>
              </div>
            ),
          },
        ]}
      />
    </Modal>
  );
}

function OrderDetailModal({ month, detail, platforms, products, onClose }: { month: string; detail: any; platforms: any[]; products: any[]; onClose: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [showVoided, setShowVoided] = useState(false);

  const load = () => {
    setLoading(true);
    listPmOrders(month, detail.platformId, detail.productId, showVoided ? 1 : 0).then((d: any) => setRows(d)).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [showVoided]);

  const columns: any[] = [
    { title: '内部订单号', dataIndex: 'internalOrderNo', width: 130 },
    { title: '线上订单号', dataIndex: 'onlineOrderNo', width: 130 },
    { title: '商品名称', dataIndex: 'productName', ellipsis: true },
    { title: 'SKU', dataIndex: 'sku', width: 100 },
    { title: '标准产品', dataIndex: 'stdProductName', width: 110 },
    { title: '数量', dataIndex: 'quantity', align: 'right', width: 60 },
    { title: '卖家实收', dataIndex: 'sellerReceived', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '退款状态', dataIndex: 'refundStatus', width: 100 },
    { title: '退款金额', dataIndex: 'refundAmount', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '计入成交', dataIndex: 'countSales', width: 80, render: (v: number) => (v ? '是' : '否') },
    {
      title: '操作', width: 150,
      render: (_: any, r: any) => (
        <Space>
          {!showVoided ? (
            <>
              <a onClick={() => setEditing(r)}>编辑</a>
              <Popconfirm title="作废后不参与计算？" onConfirm={async () => { await voidPmOrder(r.id); message.success('已作废'); load(); }}>
                <a style={{ color: '#cf1322' }}>作废</a>
              </Popconfirm>
            </>
          ) : (
            <a onClick={async () => { await recoverPmOrder(r.id); message.success('已恢复'); load(); }}>恢复</a>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Modal title={`订单明细 · ${detail.productName}`} open onCancel={onClose} footer={null} width={1100}>
      <Space style={{ marginBottom: 12 }}>
        <span style={{ color: '#888' }}>显示已作废订单：</span>
        <Switch size="small" checked={showVoided} onChange={setShowVoided} />
      </Space>
      <Table rowKey="id" columns={columns} dataSource={rows} loading={loading} size="small" scroll={{ x: 'max-content' }} pagination={{ pageSize: 20 }} />
      {editing && (
        <Modal title="编辑订单归属" open onCancel={() => setEditing(null)} onOk={async () => {
          await editPmOrder(editing.id, { productId: editing.productId, platformId: editing.platformId, countSales: editing.countSales, refundStatus: editing.refundStatus });
          message.success('已保存，汇总已重算');
          setEditing(null);
          load();
        }}>
          <Form layout="vertical">
            <Form.Item label="标准产品">
              <Select value={editing.productId} onChange={(v) => setEditing({ ...editing, productId: v })} options={products.map((p) => ({ value: p.id, label: p.name }))} showSearch optionFilterProp="label" />
            </Form.Item>
            <Form.Item label="平台">
              <Select value={editing.platformId} onChange={(v) => setEditing({ ...editing, platformId: v })} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
            </Form.Item>
            <Form.Item label="计入成交金额">
              <Switch checked={editing.countSales === 1} onChange={(v) => setEditing({ ...editing, countSales: v ? 1 : 0 })} />
            </Form.Item>
            <Form.Item label="退款状态">
              <Select value={editing.refundStatus} onChange={(v) => setEditing({ ...editing, refundStatus: v })} options={['未申请退款', '等待退款', '成功退款', '退款关闭', '部分退款成功'].map((s) => ({ value: s, label: s }))} allowClear />
            </Form.Item>
          </Form>
        </Modal>
      )}
    </Modal>
  );
}

function AdCostModal({ month, platforms, products, onClose }: { month: string; platforms: any[]; products: any[]; onClose: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showVoided, setShowVoided] = useState(false);
  const [editing, setEditing] = useState<any>(null);

  const load = () => {
    setLoading(true);
    listPmAdCosts(month).then((d: any) => setRows(showVoided ? d : d.filter((r: any) => !r.voided))).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [showVoided]);

  const columns: any[] = [
    { title: '平台', dataIndex: 'platformName', width: 80 },
    { title: '原始商品名/ID', dataIndex: 'productName', ellipsis: true },
    { title: '标准产品', dataIndex: 'stdProductName', width: 130, render: (v: string, r: any) => (r.productId == null ? <Tag color="orange">待映射</Tag> : v) },
    { title: '投流金额', dataIndex: 'amount', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    { title: '交易额', dataIndex: 'salesAmount', align: 'right', width: 100, render: (v: number | null) => (v != null ? fmtMoney(v) : '-') },
    { title: '状态', dataIndex: 'status', width: 90, render: (v: string, r: any) => (r.voided ? <Tag color="red">已作废</Tag> : r.productId == null ? <Tag color="orange">待映射</Tag> : <Tag color="green">已映射</Tag>) },
    {
      title: '操作', width: 150,
      render: (_: any, r: any) => (
        <Space>
          {!r.voided && <a onClick={() => setEditing(r)}>编辑</a>}
          {r.voided ? (
            <a onClick={async () => { await recoverPmAdCost(r.id); load(); }}>恢复</a>
          ) : (
            <Popconfirm title="作废后不参与计算？" onConfirm={async () => { await voidPmAdCost(r.id); load(); }}>
              <a style={{ color: '#cf1322' }}>作废</a>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Modal title={`投流明细 · ${month}`} open onCancel={onClose} footer={null} width={900}>
      <Space style={{ marginBottom: 12 }}>
        <span style={{ color: '#888' }}>显示已作废：</span>
        <Switch size="small" checked={showVoided} onChange={setShowVoided} />
      </Space>
      <Table rowKey="id" columns={columns} dataSource={rows} loading={loading} size="small" scroll={{ x: 'max-content' }} pagination={{ pageSize: 20 }} />
      {editing && (
        <Modal title="编辑投流记录" open onCancel={() => setEditing(null)} onOk={async () => {
          await editPmAdCost(editing.id, { productId: editing.productId, amount: editing.amount });
          message.success('已保存，汇总已重算');
          setEditing(null);
          load();
        }}>
          <Form layout="vertical">
            <Form.Item label="标准产品">
              <Select value={editing.productId} onChange={(v) => setEditing({ ...editing, productId: v })} options={products.map((p) => ({ value: p.id, label: p.name }))} showSearch optionFilterProp="label" allowClear placeholder="待映射" />
            </Form.Item>
            <Form.Item label="投流金额">
              <InputNumber value={editing.amount} onChange={(v) => setEditing({ ...editing, amount: v })} precision={2} style={{ width: '100%' }} />
            </Form.Item>
          </Form>
        </Modal>
      )}
    </Modal>
  );
}

function SkuAliasManager() {
  const [unmapped, setUnmapped] = useState<any[]>([]);
  const [aliases, setAliases] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [accepted, setAccepted] = useState<Record<string, number>>({}); // key -> skuId
  const [editAlias, setEditAlias] = useState<any>(null);
  const [editSkuId, setEditSkuId] = useState<number | undefined>();
  const [unmappedProducts, setUnmappedProducts] = useState<any[]>([]);

  const load = () => {
    listUnmappedSkus().then((d: any) => setUnmapped(d));
    listSkuAliases().then((d: any) => setAliases(d));
    listProducts().then((d: any) => setProducts(d));
    suggestSkuAliases().then((d: any) => setSuggestions(d));
    listUnmappedProducts().then((d: any) => setUnmappedProducts(d));
  };
  useEffect(() => { load(); }, []);

  const acceptSuggest = async (row: any, match: any) => {
    await saveSkuAlias({ platformId: row.platformId, platformSku: row.sku, skuId: match.skuId });
    message.success(`已接受：${row.sku} → ${match.sku}`);
    load();
  };

  const specs = products.flatMap((p: any) => (p.skus ?? []).map((s: any) => ({ ...s, productName: p.name })));

  const map = async (row: any) => {
    const key = `${row.platformId ?? ''}_${row.sku}`;
    const skuId = mapping[key];
    if (!skuId) { message.warning('请先选择内部规格'); return; }
    await saveSkuAlias({ platformId: row.platformId, platformSku: row.sku, skuId });
    message.success('已映射');
    load();
  };

  const ignore = async (row: any) => {
    await ignoreSkuAlias({ platformId: row.platformId, platformSku: row.sku, reason: '无需映射' });
    message.success('已标记为忽略');
    load();
  };

  const unmappedColumns: any[] = [
    { title: '平台', dataIndex: 'platformName', width: 90 },
    { title: '平台款号', dataIndex: 'sku', width: 150 },
    { title: '商品名称', dataIndex: 'productName', ellipsis: true },
    { title: '数量', dataIndex: 'quantity', align: 'right', width: 90 },
    { title: '订单数', dataIndex: 'orderCount', align: 'right', width: 90 },
    {
      title: '映射到内部规格',
      render: (_: any, r: any) => (
        <Select
          style={{ width: 280 }}
          placeholder="选择内部规格"
          value={mapping[`${r.platformId ?? ''}_${r.sku}`]}
          onChange={(v) => setMapping((m) => ({ ...m, [`${r.platformId ?? ''}_${r.sku}`]: v }))}
          options={specs.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}${s.name ? ' ' + s.name : ''}` }))}
        />
      ),
    },
    {
      title: '',
      width: 150,
      render: (_: any, r: any) => (
        <Space>
          <Button size="small" type="primary" onClick={() => map(r)}>映射</Button>
          <Button size="small" onClick={() => ignore(r)}>忽略</Button>
        </Space>
      ),
    },
  ];

  const aliasColumns: any[] = [
    { title: '平台', dataIndex: 'platformName', width: 100 },
    { title: '平台款号', dataIndex: 'platformSku' },
    {
      title: '内部规格',
      render: (_: any, r: any) => (r.status === 'ignored' ? <Tag color="orange">忽略</Tag> : `${r.skuCode}${r.skuName ? ' ' + r.skuName : ''}`),
    },
    { title: '忽略原因', dataIndex: 'ignoreReason', render: (v: any) => v || '-' },
    {
      title: '操作',
      width: 120,
      render: (_: any, r: any) => (
        <Space>
          {r.status !== 'ignored' && (
            <a onClick={() => { setEditAlias(r); setEditSkuId(r.skuId ?? undefined); }}>编辑映射</a>
          )}
          <Popconfirm title="删除/恢复？" onConfirm={async () => { await removeSkuAlias(r.id); load(); }}>
            <a style={{ color: '#cf1322' }}>{r.status === 'ignored' ? '恢复' : '删除'}</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Card title="自动识别候选（按 核心品类+系列关键词+规格 匹配，需人工确认后才会保存）" style={{ marginBottom: 16 }}>
        <p style={{ color: '#888' }}>核心品类不同的商品（面膜/精华液/乳液等）不会自动合并。点击「接受」才会保存映射。</p>
        <Table
          rowKey={(r) => `${r.platformId ?? ''}_${r.sku}`}
          dataSource={suggestions}
          pagination={{ pageSize: 10 }}
          size="small"
          scroll={{ x: 'max-content' }}
          expandable={{
            expandedRowRender: (r: any) => (
              <Table
                rowKey="skuId"
                dataSource={r.matches}
                pagination={false}
                size="small"
                columns={[
                  { title: '建议规格', dataIndex: 'sku' },
                  { title: '建议产品', dataIndex: 'productName' },
                  { title: '依据', dataIndex: 'reason' },
                  { title: '置信度', dataIndex: 'confidence', render: (v: number) => `${(v * 100).toFixed(0)}%` },
                  { title: '', render: (_: any, m: any) => <Button size="small" type="primary" onClick={() => acceptSuggest(r, m)}>接受</Button> },
                ]}
              />
            ),
          }}
          columns={[
            { title: '平台', dataIndex: 'platformName', width: 90 },
            { title: '平台款号', dataIndex: 'sku', width: 150 },
            { title: '商品名称', dataIndex: 'productName', ellipsis: true },
            { title: '候选数', dataIndex: 'matches', width: 80, align: 'right', render: (v: any[]) => v.length },
          ]}
        />
      </Card>
      <Card title="待处理商品映射（商品名 → 标准产品，SKU 可暂缓）" style={{ marginBottom: 16 }}>
        <p style={{ color: '#888' }}>以下商品未归类到标准产品（无款号或款号未映射）。可先只确认产品大类，SKU 暂缓；确认后销量并入该产品，后续月份自动复用。</p>
        <Table
          rowKey={(r) => `${r.platformId ?? ''}_${r.productName}`}
          dataSource={unmappedProducts}
          pagination={{ pageSize: 20 }}
          size="small"
          scroll={{ x: 'max-content' }}
          columns={[
            { title: '平台', dataIndex: 'platformName', width: 90 },
            { title: '原始商品名称', dataIndex: 'productName', ellipsis: true },
            { title: '销量', dataIndex: 'quantity', align: 'right', width: 80 },
            { title: '订单数', dataIndex: 'orderCount', align: 'right', width: 80 },
            { title: '卖家实收', dataIndex: 'seller', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '建议产品', dataIndex: 'matches', width: 160, render: (v: any[]) => (v?.length ? v[0].productName : '—') },
            {
              title: '归类到产品',
              width: 220,
              render: (_: any, r: any) => (
                <Select
                  size="small"
                  placeholder="选择标准产品"
                  showSearch
                  optionFilterProp="label"
                  style={{ width: 180, marginRight: 8 }}
                  options={products.map((p) => ({ value: p.id, label: p.name }))}
                  onChange={async (pid) => { await saveProductAlias({ platformId: r.platformId, productName: r.productName, productId: pid }); message.success(`已归类到产品（SKU 待补充）`); load(); }}
                />
              ),
            },
          ]}
        />
      </Card>
      <Card title="待映射款号（聚水潭长数字款号 → 内部规格）" style={{ marginBottom: 16 }}>
        <p style={{ color: '#888' }}>
          以下款号未匹配到内部规格，其销量已计入、但商品成本按缺失处理。请逐个选择对应的内部规格并保存映射。
        </p>
        <Table
          rowKey={(r) => `${r.platformId ?? ''}_${r.sku}`}
          columns={unmappedColumns}
          dataSource={unmapped}
          pagination={{ pageSize: 20 }}
          size="small"
          scroll={{ x: 'max-content' }}
        />
      </Card>
      <Card title="已映射别名">
        <Table rowKey="id" columns={aliasColumns} dataSource={aliases} pagination={false} size="small" />
      </Card>

      <Modal
        title={`编辑映射 · ${editAlias?.platformSku ?? ''}`}
        open={!!editAlias}
        onOk={async () => {
          if (!editSkuId) { message.warning('请选择内部规格'); return; }
          await saveSkuAlias({ platformId: editAlias.platformId, platformSku: editAlias.platformSku, skuId: editSkuId });
          message.success('映射已更新');
          setEditAlias(null);
          load();
        }}
        onCancel={() => setEditAlias(null)}
      >
        <Select
          style={{ width: '100%' }}
          placeholder="选择内部规格"
          value={editSkuId}
          onChange={setEditSkuId}
          options={specs.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}${s.name ? ' ' + s.name : ''}` }))}
        />
      </Modal>
    </div>
  );
}

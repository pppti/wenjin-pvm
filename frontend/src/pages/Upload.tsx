import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Upload as AntUpload,
} from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  classifyFlow,
  confirmUpload,
  getInterceptAllocation,
  getProductAdStatus,
  importSkuAdCosts,
  previewSkuAdCosts,
  recoverSkuAdCost,
  createSkuAdCorrection,
  listSkuAdCorrections,
  deleteSkuAdCorrection,
  mapPendingAdByName,
  listAnomalies,
  listCloudPending,
  listFlows,
  listLogisticsBills,
  listAdSpendConfirmations,
  listNoAdConfirmations,
  saveNoAdConfirmation,
  removeNoAdConfirmation,
  listPlatforms,
  listProducts,
  listUnmappedSkus,
  listUnmappedProducts,
  getDouyinDiagnosis,
  listSkuAliases,
  saveProductAlias,
  saveSkuAlias,
  listUnclassified,
  listUploads,
  listUploadTemplates,
  listRecharges,
  editFlow,
  voidFlow,
  recoverFlow,
  getUploadDetail,
  resumeUpload,
  manualExpense,
  manualExpenseBatch,
  reclassifyUpload,
  removeSkuAdCost,
  resolveAnomaly,
  resolveCloudPending,
  resolveSkuAdCost,
  revokeAdSpendConfirmation,
  saveAdSpendConfirmation,
  saveInterceptAllocation,
  saveSkuAdCost,
  saveUploadTemplate,
  uploadBill,
  voidBatch,
  recoverBatch,
} from '../api';
import { fmtMoney } from '../utils/format';

const FIELDS = [
  { key: 'platform', label: '平台列', hint: '物流账单自动分平台' },
  { key: 'product', label: '商品/产品列', hint: '商品名称/编码' },
  { key: 'category', label: '分类列', hint: '类型/账务类型/动账场景/项目' },
  { key: 'detail', label: '明细列', hint: '备注/业务描述（细分用）' },
  { key: 'orderNo', label: '订单号列', hint: '商户订单号/关联订单号/平台单号' },
  { key: 'flowNo', label: '流水号列', hint: '账务流水号/动账流水号' },
  { key: 'date', label: '日期列', hint: '发生时间/下单时间等' },
  { key: 'income', label: '收入金额列' },
  { key: 'expense', label: '支出金额列' },
  { key: 'amount', label: '动账金额列', hint: '有正负的金额' },
  { key: 'revenue', label: '销售收入', hint: '固定列模式' },
  { key: 'refund', label: '退款' },
  { key: 'adCost', label: '投流费用' },
  { key: 'logisticsCost', label: '物流费用' },
  { key: 'otherCost', label: '其他费用' },
  { key: 'withdrawal', label: '提现', hint: '不计入支出' },
  { key: 'totalExpense', label: '总支出' },
  { key: 'orders', label: '订单数' },
  { key: 'avgOrderValue', label: '客单价', hint: '客单价/件单价' },
];

const normalize = (m: Record<string, any>) => {
  const out: Record<string, string[]> = {};
  Object.entries(m || {}).forEach(([k, v]) => {
    out[k] = Array.isArray(v) ? v : [v];
  });
  return out;
};

const nowMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function Upload() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [activeKey, setActiveKey] = useState('file');
  const [resumeId, setResumeId] = useState<number | null>(null);
  useEffect(() => {
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);

  return (
    <Tabs
      activeKey={activeKey}
      onChange={setActiveKey}
      items={[
        { key: 'file', label: '文件上传', children: <FileUpload platforms={platforms} resumeId={resumeId} /> },
        { key: 'manual', label: '手动录入', children: <ManualEntry platforms={platforms} /> },
        { key: 'pdd-recharge', label: '拼多多充值/起件费', children: <PddRecharge platforms={platforms} /> },
        { key: 'sku-ad', label: '单品投流', children: <SkuAdCosts /> },
        { key: 'sku-mapping', label: 'SKU 别名映射', children: <SkuAliasMapping /> },
        { key: 'records', label: '上传记录', children: <UploadRecords onResume={(id: number) => { setResumeId(id); setActiveKey('file'); }} /> },
        { key: 'unclassified', label: '待分类项目', children: <Unclassified /> },
        { key: 'anomalies', label: '异常订单', children: <Anomalies /> },
        { key: 'cloud', label: '云仓待确认', children: <CloudPending platforms={platforms} /> },
        { key: 'cloudbills', label: '云仓对账', children: <CloudBills /> },
      ]}
    />
  );
}

function FileUpload({ platforms, resumeId }: { platforms: any[]; resumeId?: number | null }) {
  const [form] = Form.useForm();
  const [file, setFile] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [sheetName, setSheetName] = useState<string>('');
  const [mapping, setMapping] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');

  // 继续确认：加载之前「已解析但未确认」的批次，恢复字段映射确认界面
  useEffect(() => {
    if (resumeId == null) return;
    resumeUpload(resumeId)
      .then((res: any) => {
        setResult(res);
        const first = res.sheets?.[0];
        setSheetName(first?.name || '');
        setMapping(normalize(first?.mapping || {}));
        message.success('已加载待确认批次，请确认字段映射后导入');
      })
      .catch(() => message.error('加载待确认批次失败'));
  }, [resumeId]);

  const currentSheet =
    result?.sheets?.find((s: any) => s.name === sheetName) || result?.sheets?.[0];

  const doUpload = async () => {
    try {
      const v = await form.validateFields();
      if (!file) {
        message.warning('请选择账单文件');
        return;
      }
      const fd = new FormData();
      fd.append('file', file);
      if (v.platformId) fd.append('platformId', String(v.platformId));
      fd.append('month', v.month.format('YYYY-MM'));
      fd.append('recordType', v.recordType || 'summary');
      const res: any = await uploadBill(fd);
      // 重复上传：该文件已成功导入过，直接提示并定位原批次，不再进入字段映射
      if (res.duplicate) {
        message.warning(res.message || `该文件已在批次 #${res.existingBatchId} 导入过，请到「上传记录」查看`);
        setResult(null);
        setSheetName('');
        setMapping({});
        return;
      }
      setResult(res);
      const first = res.sheets?.[0];
      setSheetName(first?.name || '');
      const tpls: any = await listUploadTemplates(v.platformId);
      setTemplates(tpls || []);
      if (tpls?.length) {
        setMapping(normalize(tpls[0].mapping || {}));
        message.success(`已套用模板（批次 #${res.uploadId}，${res.sheets?.length ?? 0} 个 Sheet），请确认后导入`);
      } else {
        setMapping(normalize(first?.mapping || {}));
        message.success(`解析成功（批次 #${res.uploadId}，${res.sheets?.length ?? 0} 个 Sheet），请确认字段映射后导入`);
      }
    } catch (e: any) {
      message.error('上传解析失败：' + (e?.message || e));
    }
  };

  const onSheetChange = (name: string) => {
    setSheetName(name);
    const s = result.sheets.find((x: any) => x.name === name);
    setMapping(normalize(s?.mapping || {}));
  };

  const doConfirm = async () => {
    if (!result) return;
    setSubmitting(true);
    try {
      const m: Record<string, any> = {};
      Object.entries(mapping).forEach(([k, v]) => {
        if (v && v.length) m[k] = v.length === 1 ? v[0] : v;
      });
      const res: any = await confirmUpload({ uploadId: result.uploadId, sheetName, mapping: m });
      if (res.xhsCheck) {
        const lines = res.xhsCheck.items.map((i: any) => `${i.name}：总览 ${fmtMoney(i.overviewAmount)} / 明细 ${fmtMoney(i.detailAmount)}（${i.detailCount}笔）${i.status === '一致' ? '✓一致' : `✗差额 ${fmtMoney(i.diff)}`}`).join('；');
        if (res.xhsCheck.allPassed) message.success(`小红书三 Sheet 已解析，核验通过：${lines}`);
        else message.warning(`小红书核验有差额：${lines}${res.xhsCheck.unknownBiz?.length ? `；待分类新业务款项：${res.xhsCheck.unknownBiz.map((u: any) => u.name).join('、')}` : ''}`);
      } else if (res.fileCheck && res.fileCheck.status === 'failed') {
        message.warning(`文件完整性校验不通过：收入差额 ${fmtMoney(res.fileCheck.incomeDiff)}、支出差额 ${fmtMoney(res.fileCheck.expenseDiff)}（原始控制数收入 ${fmtMoney(res.fileCheck.footerIncome)} / 系统解析 ${fmtMoney(res.fileCheck.parsedIncome)}）`);
      } else if (res.fileCheck && res.fileCheck.status === 'passed') {
        message.success(`导入成功，文件完整性校验通过（收入/支出差额均为 0）`);
      } else if (res.note) message.info(res.note);
      else message.success(`导入成功（${res.results?.length ?? 0} 条汇总）`);
      setResult(null);
      setFile(null);
      setMapping({});
      form.resetFields();
    } catch {
      /* ignore */
    } finally {
      setSubmitting(false);
    }
  };

  const saveTpl = async () => {
    if (!tplName) {
      message.warning('请输入模板名称');
      return;
    }
    const v = form.getFieldValue('platformId');
    const m: Record<string, any> = {};
    Object.entries(mapping).forEach(([k, val]) => {
      if (val && val.length) m[k] = val.length === 1 ? val[0] : val;
    });
    await saveUploadTemplate({ platformId: v, name: tplName, mapping: m });
    message.success('模板已保存');
    setTplModalOpen(false);
    setTplName('');
    const tpls: any = await listUploadTemplates(v);
    setTemplates(tpls || []);
  };

  const previewColumns = (currentSheet?.headers ?? [])
    .slice(0, 8)
    .map((h: string, i: number) => ({
      title: h,
      dataIndex: h,
      key: i,
      ellipsis: true,
      width: 140,
    }));

  return (
    <div>
      <Card title="上传账单">
        <Form form={form} layout="inline" style={{ rowGap: 12 }}>
          <Form.Item name="platformId" label="平台">
            <Select
              allowClear
              style={{ width: 160 }}
              placeholder="自动识别"
              options={platforms.map((p) => ({ value: p.id, label: p.name }))}
            />
          </Form.Item>
          <Form.Item name="month" label="月份" initialValue={dayjs(nowMonth())} rules={[{ required: true }]}>
            <DatePicker picker="month" allowClear={false} />
          </Form.Item>
          <Form.Item name="recordType" label="类型" initialValue="summary">
            <Select
              style={{ width: 140 }}
              options={[
                { value: 'summary', label: '汇总账' },
                { value: 'detail', label: '明细账' },
              ]}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <AntUpload.Dragger
                beforeUpload={(f) => {
                  setFile(f);
                  return false;
                }}
                onRemove={() => setFile(null)}
                maxCount={1}
                showUploadList
                style={{ width: 420 }}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">点击或拖拽账单文件到此处</p>
                <p className="ant-upload-hint">支持 .xls / .xlsx / .csv，可含多个 sheet</p>
              </AntUpload.Dragger>
              <Button type="primary" onClick={doUpload}>
                上传解析
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <div style={{ background: result ? '#e6fffb' : '#fff7e6', padding: '8px 12px', marginTop: 12, borderRadius: 6, border: result ? '1px solid #87e8de' : '1px solid #ffd591' }}>
        {result ? `✅ 已解析：批次 #${result.uploadId}，${result.sheets?.length ?? 0} 个 Sheet（版本 v3）` : '⚠️ 尚未上传解析（版本 v3）'}
      </div>

      {result && currentSheet && (
        <>
          <Card
            title="字段映射确认（请核对列对应关系后点右侧「确认导入」）"
            style={{ marginTop: 16 }}
            extra={
              <Space wrap>
                <span>工作表：</span>
                <Select
                  value={sheetName}
                  style={{ width: 160 }}
                  onChange={onSheetChange}
                  options={result.sheets.map((s: any) => ({ value: s.name, label: `${s.name}（${s.rowCount}行）` }))}
                />
                {templates.length > 0 && (
                  <>
                    <span>套用模板：</span>
                    <Select
                      allowClear
                      placeholder="选择已存模板"
                      style={{ width: 180 }}
                      onChange={(id) => {
                        if (!id) return;
                        const t = templates.find((x) => x.id === id);
                        if (t) setMapping(normalize(t.mapping || {}));
                      }}
                      options={templates.map((t) => ({ value: t.id, label: t.name }))}
                    />
                  </>
                )}
                <Button onClick={() => setTplModalOpen(true)}>保存为模板</Button>
                <Button type="primary" loading={submitting} onClick={doConfirm}>
                  确认导入
                </Button>
              </Space>
            }
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
              {FIELDS.map((f) => (
                <div key={f.key}>
                  <div style={{ marginBottom: 4 }}>
                    {f.label}
                    {f.hint && <span style={{ color: '#999', fontSize: 12 }}>（{f.hint}）</span>}
                  </div>
                  <Select
                    mode="multiple"
                    allowClear
                    style={{ width: '100%' }}
                    placeholder="选择对应列"
                    value={mapping[f.key] || []}
                    onChange={(v) => setMapping((m) => ({ ...m, [f.key]: v }))}
                    options={currentSheet.headers.map((h: string) => ({ value: h, label: h }))}
                  />
                </div>
              ))}
            </div>
          </Card>

          {result.platformConflict && (
            <div style={{ marginTop: 16, padding: '12px 16px', border: '1px solid #ffccc7', borderRadius: 6, background: '#fff2f0', color: '#cf1322' }}>
              ⚠ 你选择的平台为「{result.selectedPlatformCode}」，但文件表头更符合「{result.detectedPlatformCode}」。
              已按你选择的平台处理，请确认文件类型是否正确，错误可到「上传记录」纠错。
            </div>
          )}

          <div style={{ marginTop: 16, padding: '12px 16px', border: '1px solid #e6f4ff', borderRadius: 6, background: '#f0f7ff' }}>
            <b>识别结果确认</b>（导入前请核对，错误可到「上传记录」纠错）：
            <Space wrap style={{ marginTop: 8 }}>
              <Tag color="blue">{FILE_ROLE_TEXT[result.fileRole] ?? result.fileRole ?? '待确认'}</Tag>
              <span>识别类型：{result.detectedFileType}</span>
              {result.detectedPlatformCode && <span>｜识别平台：{result.detectedPlatformCode}</span>}
              <span>｜账单月份：{form.getFieldValue('month')?.format('YYYY-MM')}</span>
              <span>
                ｜将进入：{result.fileRole === 'ERP_ORDER' ? '销售对账 → 聚水潭销售额/退款额' : result.fileRole === 'PLATFORM_SETTLEMENT' ? '销售对账 → 平台账单销售额/退款额' : '对应明细模块（不进入销售对账销售额）'}
              </span>
            </Space>
          </div>

          {result.fileSummary && (
            <Card title={`文件解析结果 · ${result.fileSummary.fileType} · ${result.fileSummary.month}`} size="small" style={{ marginTop: 16 }}>
              {result.fileSummary.footerIncome != null && (
                <div style={{ marginBottom: 8 }}>
                  <b>原始文件控制数</b>：收入合计 {fmtMoney(result.fileSummary.footerIncome)}（{result.fileSummary.footerIncomeCount} 笔）· 支出合计 {fmtMoney(result.fileSummary.footerExpense)}（{result.fileSummary.footerExpenseCount} 笔）。导入后系统会与解析金额核对，差额必须为 0。
                </div>
              )}
              <p style={{ color: '#888' }}>
                明细快递费 {fmtMoney(result.fileSummary.detailExpressFee)} + 明细操作费 {fmtMoney(result.fileSummary.detailOperationFee)}
                ；拦截入库费 {fmtMoney(result.fileSummary.interceptFee)} 默认按各平台发货明细数占比分摊（可导入后在「云仓确认」页修改）。
              </p>
              <Table
                rowKey="platformId"
                size="small"
                dataSource={result.fileSummary.platformList ?? []}
                pagination={false}
                columns={[
                  { title: '平台', dataIndex: 'name' },
                  { title: '发货明细数', dataIndex: 'count', align: 'right', width: 100 },
                  { title: '云仓快递费', dataIndex: 'expressFee', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                  { title: '云仓操作费', dataIndex: 'operationFee', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                  { title: '拦截入库分摊', dataIndex: 'interceptAllocation', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
                  { title: '平台物流合计', dataIndex: 'logisticsTotal', align: 'right', width: 120, render: (v: number) => <b>{fmtMoney(v)}</b> },
                ]}
              />
              {(result.fileSummary.pendingCount > 0 || result.fileSummary.duplicateCount > 0) && (
                <div style={{ marginTop: 8 }}>
                  {result.fileSummary.pendingCount > 0 && (
                    <Tag color="orange">待确认「其他」{result.fileSummary.pendingCount} 单（快递费 {fmtMoney(result.fileSummary.pendingExpressFee)} + 操作费 {fmtMoney(result.fileSummary.pendingOperationFee)}）</Tag>
                  )}
                  {result.fileSummary.duplicateCount > 0 && (
                    <Tag color="red">检测到 {result.fileSummary.duplicateCount} 条与本月已有物流单重复，导入时将跳过</Tag>
                  )}
                </div>
              )}
            </Card>
          )}
          {result.sheets.filter((s: any) => s.detection?.fileType === 'xiaohongshu' || s.detection?.fileType === 'xiaohongshu_service').length >= 2 && (
            <Alert
              type="info"
              showIcon
              style={{ marginTop: 16 }}
              message="已识别为小红书三 Sheet 账单：确认后将同时解析「总览」（仅作控制总额校验）、「订单结算」和「其他服务款」，Sheet1 总览不会重复入账。"
            />
          )}
          <Card title="数据预览（前 10 行）" style={{ marginTop: 16 }}>
            <Table
              rowKey={(_, i) => String(i)}
              columns={previewColumns}
              dataSource={currentSheet.preview ?? []}
              pagination={false}
              size="small"
              scroll={{ x: 'max-content' }}
            />
          </Card>
        </>
      )}

      <Modal
        title="保存为平台模板"
        open={tplModalOpen}
        onOk={saveTpl}
        onCancel={() => setTplModalOpen(false)}
      >
        <Input
          placeholder="模板名称，如：天猫汇总"
          value={tplName}
          onChange={(e) => setTplName(e.target.value)}
        />
      </Modal>
    </div>
  );
}

function ManualEntry({ platforms }: { platforms: any[] }) {
  const [platformId, setPlatformId] = useState<number | undefined>();
  const [month, setMonth] = useState(nowMonth());
  const [rows, setRows] = useState<any[]>([{ keyword: '', amount: undefined, type: undefined }]);
  const [last, setLast] = useState<any>(null);

  const setRow = (i: number, patch: any) =>
    setRows((arr) => arr.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));

  const submit = async () => {
    if (!platformId) {
      message.warning('请选择平台');
      return;
    }
    const items = rows.filter((r) => r.keyword && r.amount != null);
    if (!items.length) {
      message.warning('请至少填写一行');
      return;
    }
    const res: any = await manualExpenseBatch({ platformId, month, items });
    setLast(res);
    message.success(`已批量录入 ${res.length} 条`);
    setRows([{ keyword: '', amount: undefined, type: undefined }]);
  };

  return (
    <Card title="手动录入支出（可批量，投流/物流/其他/提现）">
      <Space style={{ marginBottom: 12 }} wrap>
        <span>平台：</span>
        <Select
          style={{ width: 150 }}
          placeholder="选择平台"
          value={platformId}
          onChange={setPlatformId}
          options={platforms.map((p) => ({ value: p.id, label: p.name }))}
        />
        <span>月份：</span>
        <DatePicker
          picker="month"
          value={dayjs(month)}
          allowClear={false}
          onChange={(d) => d && setMonth(d.format('YYYY-MM'))}
        />
      </Space>

      <Table
        rowKey={(_, i) => String(i)}
        dataSource={rows}
        pagination={false}
        size="small"
        columns={[
          {
            title: '关键词（费用名称）',
            render: (_: any, r: any, i: number) => (
              <Input
                value={r.keyword}
                placeholder="如：投流费用 / 快递费"
                onChange={(e) => setRow(i, { keyword: e.target.value })}
              />
            ),
          },
          {
            title: '金额',
            width: 160,
            render: (_: any, r: any, i: number) => (
              <InputNumber
                min={0}
                precision={2}
                style={{ width: '100%' }}
                value={r.amount}
                onChange={(v) => setRow(i, { amount: v })}
              />
            ),
          },
          {
            title: '归类',
            width: 120,
            render: (_: any, r: any, i: number) => (
              <Select
                allowClear
                placeholder="自动"
                value={r.type}
                onChange={(v) => setRow(i, { type: v })}
                options={[
                  { value: 'ad', label: '投流' },
                  { value: 'logistics', label: '物流' },
                  { value: 'other', label: '其他' },
                  { value: 'withdrawal', label: '提现' },
                ]}
              />
            ),
          },
          {
            title: '操作',
            width: 70,
            render: (_: any, _r: any, i: number) => (
              <a
                style={{ color: '#cf1322' }}
                onClick={() => setRows((arr) => arr.filter((_, idx) => idx !== i))}
              >
                删除
              </a>
            ),
          },
        ]}
      />

      <Space style={{ marginTop: 12 }}>
        <Button onClick={() => setRows((arr) => [...arr, { keyword: '', amount: undefined, type: undefined }])}>
          添加一行
        </Button>
        <Button type="primary" onClick={submit}>
          批量录入
        </Button>
      </Space>

      {last && (
        <div style={{ marginTop: 12 }}>
          <Tag color="blue">已录入 {last.length} 条</Tag>
        </div>
      )}
    </Card>
  );
}

function PddRecharge({ platforms }: { platforms: any[] }) {
  const [month, setMonth] = useState(nowMonth());
  const [amount, setAmount] = useState<number | undefined>();
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [editRec, setEditRec] = useState<any>(null);
  const [editForm, setEditForm] = useState<{ month?: string; amount?: number; note?: string }>({});

  const pdd = platforms.find((p) => p.code === 'pinduoduo');

  const load = () => {
    listRecharges().then((d: any) => setList(d || [])).catch(() => undefined);
  };
  useEffect(load, []);

  const total = list.filter((r) => !r.voided).reduce((a, r) => a + (r.amount ?? 0), 0);

  const submit = async () => {
    if (!pdd) { message.warning('未找到拼多多平台'); return; }
    if (!amount) { message.warning('请填写金额'); return; }
    setSubmitting(true);
    try {
      await manualExpense({ platformId: pdd.id, month, keyword: '拼多多充值/起件费', amount, type: 'logistics', note });
      message.success('已录入拼多多充值/起件费');
      setAmount(undefined);
      setNote('');
      load();
    } finally {
      setSubmitting(false);
    }
  };

  const submitEdit = async () => {
    await editFlow(editRec.id, { month: editForm.month, amount: editForm.amount, note: editForm.note });
    message.success('已修改');
    setEditRec(null);
    load();
  };

  return (
    <Card title="拼多多充值/起件费（与云仓费用不重复，另行增加）">
      <p style={{ color: '#888' }}>
        拼多多平台后台的快递充值/起件费没有账单，需手工录入。录入后拼多多物流总费用 = 云仓 + 生效状态的充值/起件费。
        当前生效充值费合计 <b>{fmtMoney(total)}</b>。
      </p>
      <Space wrap>
        <span>月份：</span>
        <DatePicker picker="month" value={dayjs(month)} allowClear={false} onChange={(d) => d && setMonth(d.format('YYYY-MM'))} />
        <span>金额：</span>
        <InputNumber min={0} precision={2} value={amount} onChange={(v) => setAmount(v || undefined)} placeholder="如 500.00" />
        <span>备注：</span>
        <Input style={{ width: 220 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="如：8月快递充值" />
        <Button type="primary" loading={submitting} onClick={submit}>录入</Button>
      </Space>

      <Table
        rowKey="id"
        size="small"
        style={{ marginTop: 16 }}
        dataSource={list}
        pagination={false}
        columns={[
          { title: '月份', dataIndex: 'month', width: 90 },
          { title: '金额', dataIndex: 'amount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
          { title: '备注', dataIndex: 'note', ellipsis: true, render: (v: any) => v || '-' },
          { title: '状态', dataIndex: 'voided', width: 90, render: (v: number) => (v ? <Tag>已作废</Tag> : <Tag color="green">生效</Tag>) },
          { title: '录入人', dataIndex: 'createdByName', width: 100, render: (v: any, r: any) => v || '-' },
          { title: '录入时间', dataIndex: 'createdAt', width: 150, render: (v: any) => (v ? String(v).slice(0, 19) : '-') },
          { title: '修改人', dataIndex: 'updatedByName', width: 100, render: (v: any, r: any) => v || r.voidedByName || '-' },
          {
            title: '操作',
            width: 140,
            render: (_: any, r: any) => (
              <Space>
                <a onClick={() => { setEditRec(r); setEditForm({ month: r.month, amount: r.amount, note: r.note }); }}>编辑</a>
                {r.voided ? (
                  <a onClick={async () => { await recoverFlow(r.id); message.success('已恢复'); load(); }}>恢复</a>
                ) : (
                  <Popconfirm title="作废后不再计入物流总费，可恢复" onConfirm={async () => { await voidFlow(r.id); message.success('已作废'); load(); }}>
                    <a style={{ color: '#cf1322' }}>作废</a>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal title={`编辑充值记录 · ${editRec?.month ?? ''}`} open={!!editRec} onOk={submitEdit} onCancel={() => setEditRec(null)}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <DatePicker picker="month" style={{ width: '100%' }} value={editForm.month ? dayjs(editForm.month) : null} onChange={(d) => d && setEditForm((f) => ({ ...f, month: d.format('YYYY-MM') }))} />
          <InputNumber min={0} precision={2} style={{ width: '100%' }} value={editForm.amount} onChange={(v) => setEditForm((f) => ({ ...f, amount: v || 0 }))} />
          <Input placeholder="备注" value={editForm.note} onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))} />
        </Space>
      </Modal>
    </Card>
  );
}

/** SKU/商品别名映射（与产品分析页共用同一套映射，保证全系统联动） */
function SkuAliasMapping() {
  const [unmappedSkus, setUnmappedSkus] = useState<any[]>([]);
  const [unmappedProducts, setUnmappedProducts] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);
  const [aliases, setAliases] = useState<any[]>([]);
  const [douyinDiag, setDouyinDiag] = useState<any>(null);

  const load = () => {
    listUnmappedSkus().then((d: any) => setUnmappedSkus(d)).catch(() => undefined);
    listUnmappedProducts().then((d: any) => setUnmappedProducts(d)).catch(() => undefined);
    getDouyinDiagnosis().then((d: any) => setDouyinDiag(d)).catch(() => undefined);
    listProducts().then((d: any) => { setProducts(d); setSkus(d.flatMap((p: any) => (p.skus ?? []).map((s: any) => ({ ...s, productName: p.name })))); }).catch(() => undefined);
    listSkuAliases().then((d: any) => setAliases(d)).catch(() => undefined);
  };
  useEffect(load, []);

  return (
    <div>
      <p style={{ color: '#888' }}>这里与「产品分析 → SKU 别名映射」共用同一套映射规则，任一处保存后全系统（月度测算/单品投流/短周期）即时联动。</p>
      <Card title={`抖音待映射诊断（${douyinDiag?.total ?? 0} 条未映射款号）`} size="small" style={{ marginBottom: 16 }}>
        <p style={{ color: '#888', fontSize: 12 }}>
          诊断抖音产品「反复未映射」的原因：展示原始款号/商品名、出现月份、所属批次、建议标准产品；确认后映射为长期别名规则，下次上传相同款号自动复用。
        </p>
        <Table
          rowKey={(r) => `${r.sku}`}
          dataSource={douyinDiag?.items ?? []}
          pagination={{ pageSize: 10 }}
          size="small"
          scroll={{ x: 'max-content' }}
          columns={[
            { title: '原始款号', dataIndex: 'sku', width: 150 },
            { title: '原始商品名称', dataIndex: 'productName', ellipsis: true },
            { title: '销量', dataIndex: 'quantity', align: 'right', width: 70 },
            { title: '订单数', dataIndex: 'orderCount', align: 'right', width: 70 },
            { title: '卖家实收', dataIndex: 'seller', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '出现月份', dataIndex: 'months', width: 140, render: (v: string[]) => (v?.length ? v.join('、') : '—') },
            { title: '所属批次', dataIndex: 'batchIds', width: 110, render: (v: string[]) => (v?.length ? v.join('、') : '—') },
            { title: '建议产品', dataIndex: 'matches', width: 130, render: (v: any[]) => (v?.length ? v[0].productName : '—') },
            { title: '映射到规格', width: 210, render: (_: any, r: any) => (
              <Select size="small" placeholder="选择内部规格" showSearch optionFilterProp="label" style={{ width: 180 }} options={skus.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}` }))} onChange={async (sid) => { await saveSkuAlias({ platformId: douyinDiag?.platformId ?? null, platformSku: r.sku, skuId: sid }); message.success('已映射，下次上传自动复用'); load(); }} />
            ) },
          ]}
        />
      </Card>
      <Card title="待处理商品映射（商品名 → 标准产品，SKU 可暂缓）" size="small" style={{ marginBottom: 16 }}>
        <Table
          rowKey={(r) => `${r.platformId ?? ''}_${r.productName}`}
          dataSource={unmappedProducts}
          pagination={{ pageSize: 10 }}
          size="small"
          columns={[
            { title: '平台', dataIndex: 'platformName', width: 90 },
            { title: '原始商品名称', dataIndex: 'productName', ellipsis: true },
            { title: '销量', dataIndex: 'quantity', align: 'right', width: 70 },
            { title: '订单数', dataIndex: 'orderCount', align: 'right', width: 70 },
            { title: '卖家实收', dataIndex: 'seller', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
            { title: '建议产品', dataIndex: 'matches', width: 140, render: (v: any[]) => (v?.length ? v[0].productName : '—') },
            { title: '归类到产品', width: 200, render: (_: any, r: any) => (
              <Select size="small" placeholder="选择标准产品" showSearch optionFilterProp="label" style={{ width: 170 }} options={products.map((p) => ({ value: p.id, label: p.name }))} onChange={async (pid) => { await saveProductAlias({ platformId: r.platformId, productName: r.productName, productId: pid }); message.success('已归类'); load(); }} />
            ) },
          ]}
        />
      </Card>
      <Card title="待映射款号（长数字款号 → 内部规格）" size="small" style={{ marginBottom: 16 }}>
        <Table
          rowKey={(r) => `${r.platformId ?? ''}_${r.sku}`}
          dataSource={unmappedSkus}
          pagination={{ pageSize: 10 }}
          size="small"
          columns={[
            { title: '平台', dataIndex: 'platformName', width: 90 },
            { title: '平台款号', dataIndex: 'sku', width: 150 },
            { title: '商品名称', dataIndex: 'productName', ellipsis: true },
            { title: '映射到规格', width: 200, render: (_: any, r: any) => (
              <Select size="small" placeholder="选择内部规格" showSearch optionFilterProp="label" style={{ width: 170 }} options={skus.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}` }))} onChange={async (sid) => { await saveSkuAlias({ platformId: r.platformId, platformSku: r.sku, skuId: sid }); message.success('已映射'); load(); }} />
            ) },
          ]}
        />
      </Card>
      <Card title="已映射别名" size="small">
        <Table rowKey="id" dataSource={aliases} pagination={false} size="small" columns={[
          { title: '平台', dataIndex: 'platformName', width: 90 },
          { title: '款号/商品名', render: (_: any, r: any) => r.platformSku || r.platformProductName || '-' },
          { title: '规格', dataIndex: 'skuCode', width: 100, render: (v: any) => v || '待补充' },
          { title: '状态', dataIndex: 'status', width: 80, render: (v: string) => (v === 'mapped' ? <Tag color="green">已映射</Tag> : <Tag color="orange">{v}</Tag>) },
        ]} />
      </Card>
    </div>
  );
}

function SkuAdCosts() {
  const [month, setMonth] = useState(nowMonth());
  const [matrix, setMatrix] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<any>(null);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [filterPlatform, setFilterPlatform] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [onlyConflict, setOnlyConflict] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<(string | number)[]>([]);
  const [manualOpen, setManualOpen] = useState(false);
  const [mapping, setMapping] = useState<any>(null);
  const [mappingForm] = Form.useForm();
  const [manualForm] = Form.useForm();
  const [prodNoAdForm] = Form.useForm();
  const [prodNoAdOpen, setProdNoAdOpen] = useState(false);
  const [platformNoAd, setPlatformNoAd] = useState<any[]>([]);
  const [importPreview, setImportPreview] = useState<any>(null);
  const [correction, setCorrection] = useState<any>(null);
  const [correctionForm] = Form.useForm();
  const [corrections, setCorrections] = useState<any[]>([]);
  const [corrOpen, setCorrOpen] = useState(false);
  const [showVoided, setShowVoided] = useState(false);

  const load = () => {
    setLoading(true);
    getProductAdStatus(month).then((d: any) => setMatrix(d)).catch(() => undefined).finally(() => setLoading(false));
    listNoAdConfirmations(month).then((d: any) => setPlatformNoAd(d)).catch(() => undefined);
    listSkuAdCorrections(month).then((d: any) => setCorrections(d ?? [])).catch(() => undefined);
  };
  useEffect(load, [month]);
  useEffect(() => {
    listPlatforms().then((p: any) => setPlatforms(p));
    listProducts().then((p: any) => setProducts(p));
  }, []);

  const allSkus = products.flatMap((p: any) => (p.skus ?? []).map((s: any) => ({ ...s, productName: p.name })));

  const doImport = async () => {
    if (!file) { message.warning('请选择投流费用文件'); return; }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('month', month);
    const preview: any = await previewSkuAdCosts(fd).catch(() => null);
    if (preview) setImportPreview({ file, ...preview });
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    const fd = new FormData();
    fd.append('file', importPreview.file);
    fd.append('month', month);
    const res: any = await importSkuAdCosts(fd);
    if (res.duplicate) { message.warning(res.message ?? '该文件已导入过'); }
    else message.success(`已导入 ${res.imported} 条（明确到 SKU ${res.skuMatched} 条，待确认 ${res.pending} 条，合计 ${fmtMoney(res.totalAmount)}）`);
    setImportPreview(null);
    setFile(null);
    load();
  };

  const openCorrection = (r: any) => {
    setCorrection(r);
    correctionForm.setFieldsValue({
      platformId: r.platformId ?? undefined,
      productId: r.productId ?? undefined,
      skuId: r.skuId ?? undefined,
      amount: r.amount,
      reason: '',
      note: '',
    });
  };

  const submitCorrection = async () => {
    const v = await correctionForm.validateFields();
    await createSkuAdCorrection(correction.id, {
      platformId: v.platformId ?? null,
      productId: v.productId ?? null,
      skuId: v.skuId ?? null,
      amount: v.amount,
      reason: v.reason,
      note: v.note,
    });
    message.success('修正单已保存（原始记录不变，汇总按有效版本统计）');
    setCorrection(null);
    load();
  };

  const submitManual = async () => {
    const v = await manualForm.validateFields();
    await saveSkuAdCost({ ...v, month });
    message.success('手工投流已保存');
    setManualOpen(false);
    manualForm.resetFields();
    load();
  };

  const openMapping = (r: any) => {
    setMapping(r);
    mappingForm.setFieldsValue({ productId: r.productId ?? undefined, skuId: r.skuId ?? undefined });
  };

  const submitMapping = async () => {
    const v = await mappingForm.validateFields();
    // 重新映射后恢复为已确认（解除冲突隔离），并落到新映射的产品
    await resolveSkuAdCost(mapping.id, { productId: v.productId ?? null, skuId: v.skuId ?? null, status: 'confirmed' });
    message.success('映射已保存');
    setMapping(null);
    load();
  };

  const voidConflict = async (id: number) => {
    await removeSkuAdCost(id);
    message.success('冲突记录已作废');
    load();
  };

  const submitProdNoAd = async () => {
    const v = await prodNoAdForm.validateFields();
    const res: any = await saveAdSpendConfirmation({ platformId: v.platformId, month, productId: v.productId ?? null, note: v.note });
    if (res.conflict) {
      message.warning(`已确认无投流，检测到 ${fmtMoney(res.conflictAmount)} 元投流记录已隔离（冲突待处理），可重新映射或作废`);
    } else {
      message.success('已确认产品无投流');
    }
    setProdNoAdOpen(false);
    prodNoAdForm.resetFields();
    load();
  };

  const batchNoAd = async () => {
    const targets = (matrix?.products ?? []).filter((p: any) => selectedKeys.includes(`${p.platformId}_${p.productId}`));
    let done = 0; const skipped: string[] = [];
    for (const t of targets) {
      if ((t.adAmount ?? 0) > 0) { skipped.push(`${t.platformName}·${t.productName}`); continue; }
      await saveAdSpendConfirmation({ platformId: t.platformId, month, productId: t.productId, note: '批量确认无投流' });
      done++;
    }
    message.success(`已批量确认 ${done} 个产品无投流${skipped.length ? `，跳过 ${skipped.length} 个（有投流需先处理）：${skipped.join('、')}` : ''}`);
    setSelectedKeys([]);
    load();
  };

  const adStatusMeta: Record<string, { label: string; color: string }> = {
    has_ad: { label: '有投流', color: 'geekblue' },
    no_ad: { label: '无投流', color: 'green' },
    unconfirmed: { label: '待确认', color: 'orange' },
    not_applicable: { label: '无销售', color: 'default' },
    conflict: { label: '数据冲突', color: 'red' },
  };

  const products0 = (matrix?.products ?? []) as any[];
  const rows = products0.filter((p) => {
    if (filterPlatform != null && p.platformId !== filterPlatform) return false;
    if (search && !(p.productName ?? '').includes(search)) return false;
    if (onlyPending && p.adStatus !== 'unconfirmed') return false;
    if (onlyConflict && (p.conflictAmount ?? 0) <= 0) return false;
    return true;
  });
  const confirmedNoAd = products0.filter((p) => p.adStatus === 'no_ad').length;

  // 三级结构：按平台汇总（第一级）→ 展开产品（第二级）→ 展开投流明细（第三级）
  const platformSummary = Array.from(
    rows.reduce((acc, p) => {
      const key = p.platformId;
      if (!acc.has(key)) acc.set(key, { platformId: key, platformName: p.platformName, products: [], totalAd: 0, hasAdCount: 0, noAdCount: 0, unconfirmedCount: 0 });
      const g = acc.get(key);
      g.products.push(p);
      if (p.adStatus === 'has_ad' || p.adStatus === 'direct') { g.totalAd += p.adAmount ?? 0; g.hasAdCount++; }
      else if (p.adStatus === 'no_ad' || p.adStatus === 'none') g.noAdCount++;
      else if (p.adStatus === 'unconfirmed' || p.adStatus === 'pending') g.unconfirmedCount++;
      return acc;
    }, new Map<number, any>()).values(),
  ).sort((a, b) => a.platformId - b.platformId);

  return (
    <Card
      title="单品投流（产品清单 + 确认无投流 + 冲突处理）"
      extra={<Button type="primary" onClick={() => setManualOpen(true)}>手工添加投流</Button>}
    >
      <p style={{ color: '#888' }}>
        按「月份 + 平台 + 产品大类」汇总当月完整产品清单（销售产品 ∪ 投流产品 ∪ 无投流确认产品）。
        投流状态三态：有投流 / 无投流 / 待确认；同一产品不会同时存在有效的有投流与无投流，冲突投流会隔离待处理。
        支持直接上传拼多多商品推广报表（自动识别商品ID/总花费）或系统模板。
      </p>

      <Space wrap style={{ marginBottom: 12 }}>
        <span>月份：</span>
        <DatePicker picker="month" value={dayjs(month)} allowClear={false} onChange={(d) => d && setMonth(d.format('YYYY-MM'))} />
        <span>平台：</span>
        <Select allowClear placeholder="全部" style={{ width: 120 }} value={filterPlatform} onChange={(v) => setFilterPlatform(v ?? null)} options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
        <span>产品：</span>
        <Input placeholder="搜索产品" style={{ width: 160 }} value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button size="small" type={onlyPending ? 'primary' : 'default'} onClick={() => setOnlyPending(!onlyPending)}>仅看待确认</Button>
        <Button size="small" type={onlyConflict ? 'primary' : 'default'} onClick={() => setOnlyConflict(!onlyConflict)}>仅看冲突</Button>
        <Button size="small" danger disabled={!selectedKeys.length} onClick={batchNoAd}>批量确认无投流</Button>
        <span style={{ color: '#888' }}>已确认无投流 {confirmedNoAd} / 产品 {products0.length}</span>
      </Space>

      <Space wrap style={{ marginBottom: 12 }}>
        <AntUpload beforeUpload={(f) => { setFile(f); return false; }} onRemove={() => setFile(null)} maxCount={1} showUploadList>
          <Button icon={<InboxOutlined />}>选择投流文件</Button>
        </AntUpload>
        <Button onClick={doImport}>导入</Button>
        <Button size="small" onClick={async () => { const r: any = await mapPendingAdByName(); message.success(`已按名称自动映射 ${r.mapped} 条待确认投流`); load(); }}>一键按名称映射</Button>
        <Button size="small" onClick={() => setProdNoAdOpen(true)}>+ 产品级确认无投流</Button>
        <Button size="small" onClick={() => setCorrOpen(true)}>查看修正记录</Button>
        <Button size="small" type={showVoided ? 'primary' : 'default'} onClick={() => setShowVoided(!showVoided)}>查看作废记录{(matrix?.voided ?? []).length ? `（${matrix?.voided.length}）` : ''}</Button>
      </Space>

      <div style={{ marginBottom: 12 }}>
        <b>平台整月无投流：</b>
        <Space wrap>
          {platforms.map((p) => {
            const confirmed = platformNoAd.some((c) => c.platformId === p.id);
            return confirmed ? (
              <Tag key={p.id} color="green" closable onClose={async () => { await removeNoAdConfirmation(p.id, month); message.success('已撤销平台整月无投流'); load(); }}>
                {p.name} 整月已确认无投流
              </Tag>
            ) : (
              <Popconfirm key={p.id} title={`确认 ${p.name} ${month} 整月无投流？该平台所有销售产品将自动继承无投流`} onConfirm={async () => { await saveNoAdConfirmation({ platformId: p.id, month, note: '平台整月无投流' }); message.success('已确认平台整月无投流'); load(); }}>
                <Button size="small">{p.name} 整月无投流</Button>
              </Popconfirm>
            );
          })}
        </Space>
      </div>

      {(matrix?.conflicts ?? []).length > 0 && (
        <div style={{ marginBottom: 12, background: '#fffbe6', border: '1px solid #ffe58f', padding: 8, borderRadius: 4 }}>
          <b>冲突待处理（${(matrix?.conflicts ?? []).length} 条）：</b>以下投流记录与「无投流」确认冲突，已隔离、不计入产品利润，请重新映射或作废。
          <Table
            rowKey="id"
            size="small"
            style={{ marginTop: 8 }}
            pagination={false}
            dataSource={matrix?.conflicts ?? []}
            columns={[
              { title: '平台', dataIndex: 'platformId', width: 70, render: (v: number) => platforms.find((p) => p.id === v)?.name ?? v },
              { title: '原始商品/账户', dataIndex: 'productName', ellipsis: true },
              { title: '金额', dataIndex: 'amount', align: 'right', width: 100, render: (v: number) => <span style={{ color: '#cf1322' }}>{fmtMoney(v)}</span> },
              { title: '备注', dataIndex: 'note', ellipsis: true },
              { title: '操作', width: 130, render: (_: any, r: any) => (
                <Space>
                  <a onClick={() => openMapping(r)}>重新映射</a>
                  <Popconfirm title="作废该投流记录？" onConfirm={() => voidConflict(r.id)}><a style={{ color: '#cf1322' }}>作废</a></Popconfirm>
                </Space>
              )}
            ]}
          />
        </div>
      )}

      {showVoided && (matrix?.voided ?? []).length > 0 && (
        <div style={{ marginBottom: 12, background: '#fafafa', border: '1px solid #d9d9d9', padding: 8, borderRadius: 4 }}>
          <b>已作废投流（{(matrix?.voided ?? []).length} 条）：</b>作废后不计入产品利润，可恢复。
          <Table
            rowKey="id"
            size="small"
            style={{ marginTop: 8 }}
            pagination={false}
            dataSource={matrix?.voided ?? []}
            columns={[
              { title: '平台', dataIndex: 'platformId', width: 70, render: (v: number) => platforms.find((p) => p.id === v)?.name ?? v },
              { title: '原始商品/账户', dataIndex: 'productName', ellipsis: true },
              { title: '金额', dataIndex: 'amount', align: 'right', width: 100, render: (v: number) => <span style={{ color: '#bbb', textDecoration: 'line-through' }}>{fmtMoney(v)}</span> },
              { title: '来源', dataIndex: 'source', width: 70, render: (v: string) => (v === 'file' ? '文件' : '手工') },
              { title: '操作', width: 80, render: (_: any, r: any) => (
                <a onClick={async () => { await recoverSkuAdCost(r.id); message.success('已恢复'); load(); }}>恢复</a>
              )},
            ]}
          />
        </div>
      )}

      <Table
        rowKey="platformId"
        size="small"
        loading={loading}
        dataSource={platformSummary}
        pagination={false}
        scroll={{ x: 'max-content' }}
        expandable={{
          expandedRowRender: (g: any) => (
            <Table
              rowKey={(r: any) => `${r.platformId}_${r.productId ?? 'unassigned'}`}
              size="small"
              pagination={false}
              dataSource={g.products}
              rowSelection={{ selectedRowKeys: selectedKeys, onChange: (k) => setSelectedKeys(k) }}
              expandable={{
                rowExpandable: (r: any) => (r.adRecords ?? []).length > 0,
                expandedRowRender: (r: any) => (
                  <Table
                    rowKey="id"
                    size="small"
                    pagination={false}
                    dataSource={r.adRecords}
                    columns={[
                      { title: '推广商品', dataIndex: 'productName', ellipsis: true },
                      { title: 'SKU', dataIndex: 'sku', width: 100, render: (v: any) => v || '-' },
                      { title: '账户', dataIndex: 'account', width: 100, render: (v: any) => v || '-' },
                      { title: '金额', dataIndex: 'amount', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
                      { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => (v === 'voided' ? <Tag color="default">已作废</Tag> : v === 'conflict' ? <Tag color="red">冲突</Tag> : v === 'confirmed' ? <Tag color="green">已确认</Tag> : <Tag color="orange">待确认</Tag>) },
                      { title: '来源', dataIndex: 'source', width: 70, render: (v: string) => (v === 'file' ? '文件' : '手工') },
                      { title: '备注', dataIndex: 'note', ellipsis: true },
                      { title: '操作', width: 150, render: (_: any, a: any) => (
                        <Space>
                          <a onClick={() => openMapping(a)}>映射</a>
                          {a.source === 'file' && <a onClick={() => openCorrection(a)}>修正</a>}
                          {a.status === 'voided' ? (
                            <a onClick={async () => { await recoverSkuAdCost(a.id); message.success('已恢复'); load(); }}>恢复</a>
                          ) : (
                            <Popconfirm title="作废？" onConfirm={() => voidConflict(a.id)}><a style={{ color: '#cf1322' }}>作废</a></Popconfirm>
                          )}
                        </Space>
                      )}
                    ]}
                  />
                ),
              }}
              columns={[
                { title: '产品', dataIndex: 'productName', width: 200, render: (v: any, r: any) => <span>{v || '-'}{r.productId == null ? <Tag style={{ marginLeft: 6 }}>待映射</Tag> : null}</span> },
                { title: '投流状态', dataIndex: 'adStatus', width: 100, render: (v: string) => { const m = adStatusMeta[v]; return m ? <Tag color={m.color}>{m.label}</Tag> : '-'; } },
                { title: '投流金额', dataIndex: 'adAmount', align: 'right', width: 110, render: (v: number, r: any) => r.adStatus === 'has_ad' ? fmtMoney(v) : (r.conflictAmount > 0 ? <span style={{ color: '#cf1322' }}>冲突 {fmtMoney(r.conflictAmount)}</span> : r.adStatus === 'no_ad' ? '0.00' : '—') },
                { title: '数据来源', width: 110, render: (_: any, r: any) => (r.adRecords?.length ? '投流明细' : r.noAd ? '人工确认' : '-') },
                { title: '操作', width: 140, render: (_: any, r: any) => (
                  <Space>
                    {r.noAd ? (
                      <a onClick={async () => { const c = await listAdSpendConfirmations(month); const rec = c.find((x: any) => x.platformId === r.platformId && x.productId === r.productId); if (rec) { await revokeAdSpendConfirmation(rec.id); message.success('已改为待确认'); load(); } }}>撤销无投流</a>
                    ) : (
                      <a onClick={async () => { const res: any = await saveAdSpendConfirmation({ platformId: r.platformId, month, productId: r.productId, note: '确认无投流' }); if (res.conflict) message.warning(`该产品已有 ${fmtMoney(res.conflictAmount)} 元投流，不能确认无投流`); else message.success('已确认无投流'); load(); }}>确认无投流</a>
                    )}
                    <a onClick={() => openMapping({ id: null, platformId: r.platformId, productId: r.productId, productName: r.productName, amount: 0 })}>添加投流</a>
                  </Space>
                )}
              ]}
            />
          ),
        }}
        columns={[
          { title: '平台', dataIndex: 'platformName', width: 110 },
          { title: '当月总投流费', dataIndex: 'totalAd', align: 'right', width: 130, render: (v: number) => v > 0 ? <span style={{ color: '#d48806' }}>{fmtMoney(v)}</span> : '0.00' },
          { title: '有投流产品数', dataIndex: 'hasAdCount', align: 'right', width: 110 },
          { title: '无投流产品数', dataIndex: 'noAdCount', align: 'right', width: 110 },
          { title: '待确认产品数', dataIndex: 'unconfirmedCount', align: 'right', width: 110 },
          { title: '数据状态', width: 100, render: (_: any, g: any) => g.unconfirmedCount > 0 ? <Tag color="orange">待确认 {g.unconfirmedCount}</Tag> : g.hasAdCount > 0 ? <Tag color="geekblue">有投流</Tag> : <Tag color="green">已确认</Tag> },
          { title: '操作', width: 100, render: (_: any, g: any) => <a onClick={() => setFilterPlatform(filterPlatform === g.platformId ? null : g.platformId)}>{filterPlatform === g.platformId ? '取消筛选' : '只看该平台'}</a> },
        ]}
      />

      <Modal title={`手工添加投流 · ${month}`} open={manualOpen} onOk={submitManual} onCancel={() => setManualOpen(false)}>
        <Form form={manualForm} layout="vertical">
          <Form.Item name="platformId" label="平台" rules={[{ required: true }]}>
            <Select options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="productId" label="产品大类（可选，不选=只到平台）">
            <Select allowClear options={products.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="skuId" label="规格/SKU（可选）">
            <Select allowClear showSearch optionFilterProp="label" options={allSkus.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}` }))} />
          </Form.Item>
          <Form.Item name="amount" label="投流金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`产品级确认无投流 · ${month}`} open={prodNoAdOpen} onOk={submitProdNoAd} onCancel={() => { setProdNoAdOpen(false); prodNoAdForm.resetFields(); }}>
        <Form form={prodNoAdForm} layout="vertical">
          <Form.Item name="platformId" label="平台" rules={[{ required: true }]}>
            <Select options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="productId" label="产品大类（不选=平台级）">
            <Select allowClear showSearch optionFilterProp="label" options={products.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="note" label="备注"><Input placeholder="如：本月该产品未投放" /></Form.Item>
        </Form>
        <div style={{ color: '#888', fontSize: 12 }}>若该产品已有正数投流记录，确认时会提示冲突，冲突投流将隔离待处理（不计入利润）。</div>
      </Modal>

      <Modal title={`映射投流记录（${mapping?.productName ?? mapping?.sku ?? ''} / 金额 ${fmtMoney(mapping?.amount ?? 0)}）`} open={!!mapping} onOk={submitMapping} onCancel={() => setMapping(null)}>
        <Form form={mappingForm} layout="vertical">
          <Form.Item name="productId" label="产品大类">
            <Select allowClear showSearch optionFilterProp="label" options={products.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="skuId" label="规格/SKU">
            <Select allowClear showSearch optionFilterProp="label" options={allSkus.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}` }))} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`投流导入核对 · ${month}`}
        open={!!importPreview}
        onOk={confirmImport}
        onCancel={() => setImportPreview(null)}
        okText="确认入账"
        width={620}
      >
        {importPreview && (
          <div>
            {importPreview.duplicate && <div style={{ color: '#cf1322', marginBottom: 8 }}>⚠ 该文件已在批次 #{importPreview.duplicateBatchId} 导入过，确认将不重复累计。</div>}
            <Table
              size="small"
              pagination={false}
              dataSource={[
                { k: '原文件总投流费', v: fmtMoney(importPreview.originalFileTotal) },
                { k: '识别总投流费', v: fmtMoney(importPreview.recognizedTotal) },
                { k: '新增记录', v: `${importPreview.newCount} 条（明确到 SKU ${importPreview.skuMatched}，待映射 ${importPreview.pending}）` },
                { k: '重复跳过', v: `${importPreview.duplicateCount} 条（${fmtMoney(importPreview.duplicateTotal)}）` },
                { k: '导入前系统有效投流', v: fmtMoney(importPreview.beforeTotal) },
                { k: '导入后系统有效投流', v: fmtMoney(importPreview.afterTotal) },
              ]}
              columns={[
                { title: '项目', dataIndex: 'k', width: 200 },
                { title: '值', dataIndex: 'v' },
              ]}
            />
          </div>
        )}
      </Modal>

      <Modal title={`投流修正单 · ${correction?.productName ?? correction?.sku ?? ''}`} open={!!correction} onOk={submitCorrection} onCancel={() => setCorrection(null)}>
        <p style={{ color: '#888' }}>文件导入的原始记录只读；修正单调整平台/产品/SKU/金额后，汇总按最新有效版本统计。</p>
        <Form form={correctionForm} layout="vertical">
          <Form.Item name="platformId" label="平台">
            <Select allowClear options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="productId" label="产品大类">
            <Select allowClear showSearch optionFilterProp="label" options={products.map((p) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          <Form.Item name="skuId" label="规格/SKU">
            <Select allowClear showSearch optionFilterProp="label" options={allSkus.map((s) => ({ value: s.id, label: `${s.productName} / ${s.sku}` }))} />
          </Form.Item>
          <Form.Item name="amount" label="有效金额" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label="修正原因"><Input placeholder="如：归错产品 / 金额口径修正" /></Form.Item>
          <Form.Item name="note" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title={`投流修正记录 · ${month}`} open={corrOpen} onCancel={() => setCorrOpen(false)} footer={null} width={860}>
        <Table
          rowKey="id"
          size="small"
          dataSource={corrections}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: '原始ID', dataIndex: 'skuAdCostId', width: 80 },
            { title: '平台', dataIndex: 'platformName', width: 90 },
            { title: '产品', dataIndex: 'productName', width: 150, render: (v: any) => v || '未映射' },
            { title: '规格', dataIndex: 'skuName', width: 100, render: (v: any) => v || '-' },
            { title: '有效金额', dataIndex: 'amount', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
            { title: '修改前金额', width: 100, align: 'right', render: (_: any, r: any) => (r.before ? fmtMoney(r.before.amount) : '-') },
            { title: '原因', dataIndex: 'reason', ellipsis: true },
            { title: '备注', dataIndex: 'note', ellipsis: true },
            { title: '时间', dataIndex: 'createdAt', width: 150, render: (v: any) => (v ? String(v).slice(0, 19) : '-') },
            { title: '操作', width: 70, render: (_: any, r: any) => (
              <Popconfirm title="删除修正单？将回到原始值" onConfirm={async () => { await deleteSkuAdCorrection(r.id); message.success('已撤销修正'); load(); setCorrOpen(false); }}><a style={{ color: '#cf1322' }}>撤销</a></Popconfirm>
            ) },
          ]}
        />
      </Modal>
    </Card>
  );
}

const FILE_ROLE_TEXT: Record<string, string> = {
  ERP_ORDER: '聚水潭 ERP 订单',
  PLATFORM_SETTLEMENT: '平台结算账单',
  AD_SPEND: '投流账单',
  WAREHOUSE_LOGISTICS: '云仓物流账单',
  OTHER_EXPENSE: '其他费用账单',
  UNKNOWN: '待确认文件',
};

function UploadRecords({ onResume }: { onResume?: (id: number) => void }) {
  const [list, setList] = useState<any[]>([]);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [editRec, setEditRec] = useState<any>(null);
  const [editForm, setEditForm] = useState<{ platformId?: number | null; month?: string; computeStatus?: string }>({});

  const load = () => {
    setLoading(true);
    listUploads({ pageSize: 100 }).then((d: any) => setList(d.list ?? d.data ?? [])).catch(() => undefined).finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    listPlatforms().then((p: any) => setPlatforms(p));
  }, []);

  const openDetail = async (id: number) => {
    setDetail(await getUploadDetail(id));
  };

  const openEdit = (r: any) => {
    setEditRec(r);
    setEditForm({ platformId: r.platformId ?? undefined, month: r.month, computeStatus: r.computeStatus ?? 'formal' });
  };

  const submitEdit = async () => {
    if (!editRec) return;
    await reclassifyUpload(editRec.id, { platformId: editForm.platformId ?? null, month: editForm.month, computeStatus: editForm.computeStatus });
    message.success('已重新解析（旧解析结果作废，生成新版本；仅核验不入账的批次不参与经营统计）');
    setEditRec(null);
    load();
  };

  const doVoid = async (r: any) => {
    await voidBatch(r.id);
    message.success(`批次 #${r.id} 已作废，派生数据已退出计算（可恢复）`);
    load();
  };

  const doRecover = async (r: any) => {
    await recoverBatch(r.id);
    message.success(`批次 #${r.id} 已恢复正式入账`);
    load();
  };

  return (
    <Card title="上传记录 / 批次管理（查看识别角色、纠错重解析）">
      <p style={{ color: '#888' }}>
        每个文件按内容识别为不同「文件角色」：只有「平台结算账单」进入销售对账的平台账单列，「聚水潭 ERP 订单」进入聚水潭列。
        识别错误可点「纠错」改平台/月份后重新解析，无需重新上传文件。
      </p>
      <Table
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={list}
        pagination={{ pageSize: 30 }}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: '批次号', dataIndex: 'id', width: 70 },
          { title: '原始文件名', dataIndex: 'fileName', ellipsis: true },
          { title: '账单月份', dataIndex: 'month', width: 90 },
          { title: '平台', dataIndex: 'platformId', width: 100, render: (v: any) => (v ? platforms.find((p) => p.id === v)?.name ?? `#${v}` : '自动识别') },
          { title: '文件角色', dataIndex: 'detectedType', width: 170, render: (v: string, r: any) => (
            <Space direction="vertical" size={0}>
              <span>{v ? <Tag color="blue">{FILE_ROLE_TEXT[v] ?? v}</Tag> : <Tag color="orange">待确认</Tag>}</span>
              {r.computeStatus === 'verification' && <Tag color="red">汇总核验·不入账</Tag>}
              {r.computeStatus === 'voided' && <Tag color="default">已作废</Tag>}
            </Space>
          ) },
          { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => (v === 'success' ? <Tag color="green">已生效</Tag> : <Tag color="orange">{v}</Tag>) },
          { title: '行数', dataIndex: 'rowCount', width: 70, align: 'right' },
          { title: '操作', width: 220, render: (_: any, r: any) => (
            <Space>
              {r.status === 'parsing' && (
                <a style={{ color: '#1677ff', fontWeight: 600 }} onClick={() => onResume?.(r.id)}>继续确认</a>
              )}
              <a onClick={() => openDetail(r.id)}>详情</a>
              <a onClick={() => openEdit(r)}>纠错</a>
              {r.computeStatus === 'voided' ? (
                <a onClick={() => doRecover(r)}>恢复</a>
              ) : (
                <Popconfirm title={`作废批次 #${r.id}？其派生流水将全部退出计算（可恢复）`} onConfirm={() => doVoid(r)}>
                  <a style={{ color: '#cf1322' }}>作废</a>
                </Popconfirm>
              )}
            </Space>
          ) },
        ]}
      />

      <Modal title={`批次 #${detail?.id ?? ''} 详情`} open={!!detail} onCancel={() => setDetail(null)} footer={null} width={720}>
        {detail && (
          <div>
            <p>文件名：<b>{detail.fileName}</b> ｜ 平台：{detail.platformName} ｜ 月份：{detail.month}</p>
            <p>识别角色：<b>{FILE_ROLE_TEXT[detail.fileRole] ?? detail.fileRole}</b>（识别类型 {detail.detectedType}）｜ 状态：{detail.status}</p>
            <p>流水 {detail.flowCount} 条 ｜ 解析收入 {fmtMoney(detail.parsedIncome ?? 0)} ｜ 解析支出 {fmtMoney(detail.parsedExpense ?? 0)}</p>
            <Table rowKey="name" size="small" dataSource={detail.sheets ?? []} pagination={false} columns={[
              { title: 'Sheet', dataIndex: 'name' },
              { title: '行数', dataIndex: 'rowCount', align: 'right', width: 80 },
              { title: '角色', dataIndex: 'fileRole', width: 160, render: (v: string) => FILE_ROLE_TEXT[v] ?? v },
            ]} />
          </div>
        )}
      </Modal>

      <Modal title={`纠错批次 #${editRec?.id ?? ''}（改平台/月份后重新解析）`} open={!!editRec} onOk={submitEdit} onCancel={() => setEditRec(null)}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Select
            allowClear
            placeholder="平台（不选=自动识别）"
            style={{ width: '100%' }}
            value={editForm.platformId}
            onChange={(v) => setEditForm((f) => ({ ...f, platformId: v }))}
            options={platforms.map((p) => ({ value: p.id, label: p.name }))}
          />
          <DatePicker
            picker="month"
            style={{ width: '100%' }}
            value={editForm.month ? dayjs(editForm.month) : null}
            onChange={(d) => d && setEditForm((f) => ({ ...f, month: d.format('YYYY-MM') }))}
          />
          <Select
            placeholder="计算状态（正式入账 / 仅核验不入账）"
            style={{ width: '100%' }}
            value={editForm.computeStatus}
            onChange={(v) => setEditForm((f) => ({ ...f, computeStatus: v }))}
            options={[
              { value: 'formal', label: '正式入账（生成经营流水，进入报表）' },
              { value: 'verification', label: '仅核验不入账（只保存控制总额，不进入报表）' },
            ]}
          />
        </Space>
        <div style={{ color: '#888', fontSize: 12, marginTop: 8 }}>重新解析会作废旧解析结果并生成新版本；标记为「仅核验不入账」的批次只作控制总额核验、不参与经营统计，已关账月份需先重新打开。</div>
      </Modal>
    </Card>
  );
}

function typeText(t: string) {
  return { ad: '投流费用', logistics: '物流费用', other: '其他费用', withdrawal: '提现' }[t] || t;
}

function Unclassified() {
  const [month, setMonth] = useState(nowMonth());
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [cats, setCats] = useState<Record<number, string>>({});

  const load = () => {
    setLoading(true);
    listUnclassified(month)
      .then((d: any) => {
        setList(d.list ?? []);
        setTotal(d.total ?? 0);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };
  useEffect(load, [month]);

  const doClassify = async (flowId: number, category: string, saveRule: boolean) => {
    await classifyFlow({ flowId, category, saveRule });
    message.success(saveRule ? '已归类并保存为自动规则' : '已仅修改本条');
    setCats((c) => {
      const next = { ...c };
      delete next[flowId];
      return next;
    });
    load();
  };

  const categoryOptions = [
    { value: 'revenue', label: '销售收入' },
    { value: 'refund', label: '退款' },
    { value: 'ad', label: '投流' },
    { value: 'logistics', label: '物流' },
    { value: 'other', label: '其他费用' },
    { value: 'withdrawal', label: '提现（不计入利润）' },
  ];

  const columns: any[] = [
    { title: '发生时间', dataIndex: 'occurTime', width: 110, render: (v: any) => (v ? String(v).slice(0, 10) : '-') },
    { title: '平台', dataIndex: 'platformName', width: 90 },
    { title: '方向', dataIndex: 'direction', width: 70, render: (v: string) => (v === 'income' ? <Tag color="green">收入</Tag> : <Tag color="red">支出</Tag>) },
    { title: '金额', dataIndex: 'stdAmount', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    { title: '原始账务类型', dataIndex: 'rawType', width: 130, render: (v: any) => v || '-' },
    { title: '备注/描述', dataIndex: 'remark', ellipsis: true, render: (v: any, r: any) => v || r.description || '-' },
    {
      title: '归到类目',
      width: 300,
      render: (_: any, r: any) => (
        <Space wrap>
          <Select
            size="small"
            style={{ width: 150 }}
            placeholder="选择类目"
            value={cats[r.id]}
            onChange={(v) => setCats((c) => ({ ...c, [r.id]: v }))}
            options={categoryOptions}
          />
          <Button
            size="small"
            onClick={() => (cats[r.id] ? doClassify(r.id, cats[r.id], false) : message.warning('请先选择类目'))}
          >
            仅本条
          </Button>
          <Button
            size="small"
            type="primary"
            onClick={() => (cats[r.id] ? doClassify(r.id, cats[r.id], true) : message.warning('请先选择类目'))}
          >
            保存为规则
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="待分类项目（未命中自动分类规则的流水）"
      extra={
        <DatePicker
          picker="month"
          value={dayjs(month)}
          allowClear={false}
          onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
        />
      }
    >
      <p style={{ color: '#888' }}>
        系统无法自动识别的支出会进入这里。选择正确类目后，可选「仅修改本条」或「保存为以后自动使用的规则」。
      </p>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={list}
        loading={loading}
        pagination={{ pageSize: 20, total }}
        size="small"
        scroll={{ x: 'max-content' }}
      />
    </Card>
  );
}

function Anomalies() {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = () => {
    setLoading(true);
    listAnomalies()
      .then((d: any) => setList(d))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const doResolve = async (row: any, include: boolean) => {
    await resolveAnomaly({ platformId: row.platformId, sku: row.sku, include });
    message.success(include ? '已标记为计入销量/销售额' : '已排除');
    load();
  };

  const columns: any[] = [
    { title: '平台', dataIndex: 'platformName', width: 90 },
    { title: '款号', dataIndex: 'sku', width: 150 },
    { title: '商品名称', dataIndex: 'productName', ellipsis: true },
    { title: '行数', dataIndex: 'lineCount', align: 'right', width: 70 },
    { title: '订单数', dataIndex: 'orderCount', align: 'right', width: 80 },
    { title: '数量', dataIndex: 'quantity', align: 'right', width: 90 },
    { title: '商品金额', dataIndex: 'productAmount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
    { title: '卖家实收', dataIndex: 'sellerReceived', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
    {
      title: '操作',
      width: 180,
      render: (_: any, r: any) => (
        <Space>
          <Button size="small" type="primary" onClick={() => doResolve(r, true)}>计入销量</Button>
          <Button size="small" onClick={() => doResolve(r, false)}>排除</Button>
        </Space>
      ),
    },
  ];

  return (
    <Card title="异常订单待确认（数量异常高 / 商品金额与实收严重不一致）">
      <p style={{ color: '#888' }}>
        这些记录暂未计入销量和销售额（如试用装、赠送活动或字段异常）。确认后可「计入销量」，否则保持排除。
      </p>
      <Table
        rowKey={(r) => `${r.platformId ?? ''}_${r.sku}`}
        columns={columns}
        dataSource={list}
        loading={loading}
        pagination={{ pageSize: 20 }}
        size="small"
        scroll={{ x: 'max-content' }}
      />
    </Card>
  );
}

function CloudPending({ platforms }: { platforms: any[] }) {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [target, setTarget] = useState<Record<string, number | 'public'>>({});

  const load = () => {
    setLoading(true);
    listCloudPending()
      .then((d: any) => setList(d))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const keyOf = (r: any) => `${r.batchId}_${r.logisticsNo}_${r.platformOrderNo}`;

  const doResolve = async (row: any) => {
    const v = target[keyOf(row)];
    if (v === undefined) {
      message.warning('请选择归入平台或公司公共');
      return;
    }
    await resolveCloudPending({
      batchId: row.batchId,
      logisticsNo: row.logisticsNo,
      platformOrderNo: row.platformOrderNo,
      platformId: v === 'public' ? null : v,
      public: v === 'public',
    });
    message.success('已确认');
    setTarget((t) => {
      const next = { ...t };
      delete next[keyOf(row)];
      return next;
    });
    load();
  };

  const columns: any[] = [
    { title: '物流单号', dataIndex: 'logisticsNo', width: 170 },
    { title: '平台单号', dataIndex: 'platformOrderNo', width: 180, render: (v: any) => v || '-' },
    { title: '商品', dataIndex: 'productName', ellipsis: true },
    { title: '快递价格', dataIndex: 'expressFee', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    { title: '操作费', dataIndex: 'operationFee', align: 'right', width: 90, render: (v: number) => fmtMoney(v) },
    { title: '明细合计', dataIndex: 'amount', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
    {
      title: '归入',
      width: 280,
      render: (_: any, r: any) => (
        <Space>
          <Select
            size="small"
            style={{ width: 150 }}
            placeholder="选择平台"
            value={target[keyOf(r)]}
            onChange={(v) => setTarget((t) => ({ ...t, [keyOf(r)]: v }))}
            options={[
              ...platforms.map((p) => ({ value: p.id, label: p.name })),
              { value: 'public' as const, label: '公司公共物流' },
            ]}
          />
          <Button size="small" type="primary" onClick={() => doResolve(r)}>确认</Button>
        </Space>
      ),
    },
  ];

  return (
    <Card title="云仓「其他/无法识别」平台待确认">
      <p style={{ color: '#888' }}>
        云仓账单中无法自动匹配平台的物流单（原「其他」平台）进入这里，不丢失。请逐条归入具体平台，或标记为公司公共物流。
      </p>
      <Table
        rowKey={keyOf}
        columns={columns}
        dataSource={list}
        loading={loading}
        pagination={{ pageSize: 20 }}
        size="small"
        scroll={{ x: 'max-content' }}
      />
    </Card>
  );
}

function CloudBills() {
  const [month, setMonth] = useState(nowMonth());
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [interceptBill, setInterceptBill] = useState<any>(null);
  const [interceptData, setInterceptData] = useState<any>(null);
  const [manualAmts, setManualAmts] = useState<Record<number, number>>({});

  const load = () => {
    setLoading(true);
    listLogisticsBills(month)
      .then((d: any) => setList(d))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };
  useEffect(load, [month]);

  const openIntercept = async (row: any) => {
    setInterceptBill(row);
    setManualAmts({});
    setInterceptData(await getInterceptAllocation(row.id));
  };

  const saveIntercept = async (method: 'even' | 'manual' | 'public') => {
    const payload: any = { method };
    if (method === 'manual') {
      payload.allocations = (interceptData?.platformOrders ?? []).map((p: any) => ({
        platformId: p.platformId,
        amount: manualAmts[p.platformId] ?? 0,
      }));
    }
    await saveInterceptAllocation(interceptBill.id, payload);
    message.success('拦截费已分摊到平台');
    setInterceptBill(null);
    load();
  };

  const columns: any[] = [
    { title: '批次', dataIndex: 'batchId', width: 70, render: (v: number) => `#${v}` },
    { title: '月份', dataIndex: 'month', width: 90 },
    { title: '总单量', dataIndex: 'totalOrders', align: 'right', width: 80 },
    { title: '明细快递费', dataIndex: 'expressFee', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
    { title: '明细操作费', dataIndex: 'operationFee', align: 'right', width: 110, render: (v: number) => fmtMoney(v) },
    { title: '平台物流小计', dataIndex: 'platformAmount', align: 'right', width: 120, render: (v: number) => <b>{fmtMoney(v)}</b> },
    { title: '拦截入库费', dataIndex: 'interceptFee', align: 'right', width: 100, render: (v: number) => fmtMoney(v) },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v: string) => (v === 'confirmed' ? <Tag color="green">已确认</Tag> : <Tag color="orange">待确认</Tag>),
    },
    {
      title: '操作',
      width: 110,
      render: (_: any, r: any) => (Number(r.interceptFee) > 0 ? <a onClick={() => openIntercept(r)}>分摊拦截费</a> : '-'),
    },
  ];

  return (
    <Card
      title="云仓费用确认单"
      extra={
        <DatePicker
          picker="month"
          value={dayjs(month)}
          allowClear={false}
          onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
        />
      }
    >
      <p style={{ color: '#888' }}>
        云仓物流只按 Sheet1 的「快递价格 + 操作费」汇总，不做任何抵扣。拦截入库费默认按各平台发货明细数占比分摊，可点「分摊拦截费」修改；Sheet3 汇总仅作财务参考，不参与平台物流计算。
      </p>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={list}
        loading={loading}
        pagination={false}
        size="small"
        scroll={{ x: 'max-content' }}
      />

      <Modal
        title={`分摊拦截入库费 · 批次 #${interceptBill?.batchId ?? ''}`}
        open={!!interceptBill}
        onCancel={() => setInterceptBill(null)}
        footer={[
          <Button key="public" onClick={() => saveIntercept('public')}>作公共（不分摊）</Button>,
          <Button key="even" onClick={() => saveIntercept('even')}>按单量比例分摊</Button>,
          <Button key="manual" type="primary" onClick={() => saveIntercept('manual')}>按下方金额手工分摊</Button>,
        ]}
        width={560}
      >
        <p style={{ color: '#888' }}>
          拦截入库费共 {fmtMoney(interceptData?.interceptFee ?? 0)} 元，默认按各平台发货明细数占比分摊（可点「按单量比例」重置）。选择「作公共」或填入各平台金额手工分摊，合计须等于拦截费才能确认。
        </p>
        <Table
          rowKey="platformId"
          size="small"
          dataSource={interceptData?.platformOrders ?? []}
          pagination={false}
          columns={[
            { title: '平台', dataIndex: 'platformName' },
            { title: '物流单数', dataIndex: 'count', align: 'right', width: 90 },
            {
              title: '分摊金额',
              width: 160,
              render: (_: any, p: any) => (
                <InputNumber
                  min={0}
                  precision={2}
                  style={{ width: '100%' }}
                  value={manualAmts[p.platformId] ?? 0}
                  onChange={(v) => setManualAmts((m) => ({ ...m, [p.platformId]: v || 0 }))}
                />
              ),
            },
          ]}
        />
      </Modal>
    </Card>
  );
}

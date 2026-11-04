import { useEffect, useState } from 'react';
import { Card, Descriptions, Table, Tag } from 'antd';
import { getStorageInfo } from '../api';

export default function Setting() {
  const [info, setInfo] = useState<any>(null);

  useEffect(() => {
    getStorageInfo().then((d: any) => setInfo(d)).catch(() => undefined);
  }, []);

  const retentionRows = info
    ? Object.entries(info.retention).map(([k, v]) => ({ key: k, days: v as number }))
    : [];
  const retentionLabels: Record<string, string> = {
    loginSuccess: '普通登录成功记录',
    loginFail: '登录失败及安全异常',
    operationLogs: '操作/审计日志',
    uploadTemp: '上传失败临时文件',
    simulationDraft: '未保存活动测算草稿',
    simulation: '普通活动试算记录',
  };

  return (
    <div>
      <Card title="系统设置">
        <Descriptions column={1} bordered size="middle">
          <Descriptions.Item label="系统名称">问金pvm · 多电商平台综合销售汇总系统</Descriptions.Item>
          <Descriptions.Item label="支持平台">拼多多 / 天猫 / 抖音 / 小红书</Descriptions.Item>
          <Descriptions.Item label="利润口径">
            毛利 = 净收入 - 产品成本 - 投流 - 物流 - 其他直接成本；净利 = 毛利 - 工资分摊
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Card title="数据保留与清理" style={{ marginTop: 16 }}>
        <Descriptions column={2} bordered size="middle" style={{ marginBottom: 16 }}>
          <Descriptions.Item label="数据库占用">{info?.databaseSizeText ?? '-'}</Descriptions.Item>
          <Descriptions.Item label="原始附件占用">{info?.attachmentSizeText ?? '-'}（{info?.attachmentCount ?? 0} 个文件）</Descriptions.Item>
          <Descriptions.Item label="操作日志">{info?.counts?.operationLogs ?? 0} 条</Descriptions.Item>
          <Descriptions.Item label="登录日志">{info?.counts?.loginLogs ?? 0} 条</Descriptions.Item>
          <Descriptions.Item label="上传记录">{info?.counts?.uploads ?? 0} 条</Descriptions.Item>
          <Descriptions.Item label="原始流水">{info?.counts?.flows ?? 0} 条</Descriptions.Item>
          <Descriptions.Item label="聚水潭订单行">{info?.counts?.jstLines ?? 0} 条</Descriptions.Item>
          <Descriptions.Item label="活动测算记录">{info?.counts?.simulations ?? 0} 条</Descriptions.Item>
        </Descriptions>

        <div style={{ fontWeight: 600, marginBottom: 8 }}>建议默认保留期限</div>
        <Table
          rowKey="key"
          size="small"
          pagination={false}
          dataSource={retentionRows}
          columns={[
            { title: '数据类型', dataIndex: 'key', render: (v: string) => retentionLabels[v] ?? v },
            { title: '保留天数', dataIndex: 'days', align: 'right', width: 120 },
          ]}
        />

        <div style={{ fontWeight: 600, margin: '16px 0 8px' }}>禁止自动删除的财务/主数据</div>
        <div>
          {(info?.protected ?? []).map((p: string) => <Tag key={p} style={{ marginBottom: 4 }}>{p}</Tag>)}
        </div>
      </Card>
    </div>
  );
}

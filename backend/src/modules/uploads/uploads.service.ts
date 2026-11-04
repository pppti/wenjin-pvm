import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { join } from 'path';
import { readFileSync } from 'fs';
import * as crypto from 'crypto';
import { UploadRecord } from '../../database/entities/upload-record.entity';
import { SalesData } from '../../database/entities/sales-data.entity';
import { ExpenseData } from '../../database/entities/expense-data.entity';
import { DataStatus } from '../../database/entities/data-status.entity';
import { UploadTemplate } from '../../database/entities/upload-template.entity';
import { ExpenseRule } from '../../database/entities/expense-rule.entity';
import { FinanceCategory } from '../../database/entities/finance-category.entity';
import { Product } from '../../database/entities/product.entity';
import { StandardFlow } from '../../database/entities/standard-flow.entity';
import { ErpOrder } from '../../database/entities/erp-order.entity';
import { JstOrderLine } from '../../database/entities/jst-order-line.entity';
import { LogisticsBill } from '../../database/entities/logistics-bill.entity';
import { LogisticsInterceptAllocation } from '../../database/entities/logistics-intercept-allocation.entity';
import { SkuAdCost } from '../../database/entities/sku-ad-cost.entity';
import { SkuAdCostCorrection } from '../../database/entities/sku-ad-cost-correction.entity';
import { Platform } from '../../database/entities/platform.entity';
import { StandardCategory } from '../../database/entities/standard-category.entity';
import { CategoryMappingRule } from '../../database/entities/category-mapping-rule.entity';
import { MonthStatus } from '../../database/entities/month-status.entity';
import { DouyinInsuranceLine } from '../../database/entities/douyin-insurance-line.entity';
import { StorageService } from '../storage/storage.service';
import { SummaryService } from '../summary/summary.service';
import { parseBill, ParsedBill } from './bill-parser.util';
import {
  autoMapFields,
  classifyExpenseCategory,
  classifyExpenseKeyword,
  isSummaryRow,
  matchPlatformName,
  toNumber,
} from './field-mapping.util';
import { detectFileType, fileRoleFromType, parseCloudBillSummary, parseDouyinDetail, parseDouyinInsuranceLines, parseErpOrders, parseJstOrderLines, parseStandardFlows, parseXiaohongshuSettlement, parseXiaohongshuServiceFees, parseXiaohongshuOverview, parseWechatPayment } from './standard-parser.util';
import { classifyFlow, classifySubcategory } from './flow-classifier.util';
import { normalizeProductName, extractCategory } from '../simulation/sku-suggestion.util';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { UploadDto } from './dto/upload.dto';
import { ConfirmUploadDto } from './dto/confirm-upload.dto';
import { QueryUploadDto } from './dto/query-upload.dto';
import { ManualExpenseDto } from './dto/manual-expense.dto';
import { ManualExpenseBatchDto } from './dto/manual-batch.dto';
import { SaveTemplateDto } from './dto/save-template.dto';
import { CreateCategoryDto } from './dto/create-category.dto';

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(
    @InjectRepository(UploadRecord) private readonly uploadRecords: Repository<UploadRecord>,
    @InjectRepository(SalesData) private readonly salesData: Repository<SalesData>,
    @InjectRepository(ExpenseData) private readonly expenseData: Repository<ExpenseData>,
    @InjectRepository(UploadTemplate) private readonly templates: Repository<UploadTemplate>,
    @InjectRepository(ExpenseRule) private readonly expenseRules: Repository<ExpenseRule>,
    @InjectRepository(FinanceCategory) private readonly financeCategories: Repository<FinanceCategory>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(StandardFlow) private readonly standardFlows: Repository<StandardFlow>,
    @InjectRepository(ErpOrder) private readonly erpOrders: Repository<ErpOrder>,
    @InjectRepository(JstOrderLine) private readonly jstOrderLines: Repository<JstOrderLine>,
    @InjectRepository(LogisticsBill) private readonly logisticsBills: Repository<LogisticsBill>,
    @InjectRepository(LogisticsInterceptAllocation) private readonly interceptAllocations: Repository<LogisticsInterceptAllocation>,
    @InjectRepository(SkuAdCost) private readonly skuAdCosts: Repository<SkuAdCost>,
    @InjectRepository(SkuAdCostCorrection) private readonly skuAdCostCorrections: Repository<SkuAdCostCorrection>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(StandardCategory) private readonly standardCategories: Repository<StandardCategory>,
    @InjectRepository(CategoryMappingRule) private readonly categoryMappingRules: Repository<CategoryMappingRule>,
    @InjectRepository(MonthStatus) private readonly monthStatuses: Repository<MonthStatus>,
    @InjectRepository(DouyinInsuranceLine) private readonly insuranceLines: Repository<DouyinInsuranceLine>,
    private readonly storage: StorageService,
    private readonly dataSource: DataSource,
    private readonly summaryService: SummaryService,
  ) {}

  /** 上传并解析（支持多 sheet），返回各 sheet 的字段映射预览 */
  async upload(file: Express.Multer.File, dto: UploadDto, user: AuthenticatedUser) {
    if (!file) throw new BadRequestException('请上传文件');

    if (dto.platformId) {
      const platform = await this.platforms.findOne({ where: { id: dto.platformId } });
      if (!platform) throw new BadRequestException('平台不存在');
      if (!user.platformIds.includes(dto.platformId)) throw new ForbiddenException('无权操作该平台');
    }

    // 先解析（失败不生成半成品批次，并给出具体错误原因）
    let parsed: ParsedBill;
    try {
      parsed = await parseBill(file.buffer, file.originalname);
    } catch (e) {
      const ext = (file.originalname.split('.').pop() || '').toLowerCase();
      if (!['xlsx', 'xls', 'csv'].includes(ext)) {
        throw new BadRequestException(`文件格式不支持：仅支持 .xls / .xlsx / .csv，当前为 ${ext || '无后缀'}`);
      }
      const msg = String((e as Error)?.message ?? '');
      if (msg.includes('没有有效数据') || msg.includes('无有效数据') || msg.includes('Empty')) {
        throw new BadRequestException('文件解析失败：文件没有有效数据行（Sheet 可能缺失或为空）');
      }
      if (msg.includes('表头') || msg.includes('header')) {
        throw new BadRequestException(`文件解析失败：表头无法识别（${msg}）`);
      }
      throw new BadRequestException(`文件解析失败：${msg || '文件可能已损坏或格式不正确，请重新导出后重试'}`);
    }
    // Sheet / 表头具体校验
    if (!parsed.sheets.length) {
      throw new BadRequestException('文件解析失败：没有识别到任何 Sheet（Sheet 缺失）');
    }
    if (!parsed.sheets.some((s) => s.headers && s.headers.length > 0)) {
      throw new BadRequestException('文件解析失败：表头无法识别（缺少有效的列标题）');
    }

    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    // 内容指纹去重：仅拦截「正式入账」的批次；已作废(voided)/仅核验(verification)的批次允许重新上传
    const dup = await this.uploadRecords.findOne({ where: { fileHash, status: 'success', computeStatus: 'formal' } });
    if (dup) {
      return {
        uploadId: null,
        duplicate: true,
        existingBatchId: dup.id,
        existingFileName: dup.fileName,
        message: `文件内容与已入账批次 #${dup.id}（${dup.fileName}）相同，请勿重复上传`,
      };
    }

    const record = await this.uploadRecords.save(
      this.uploadRecords.create({
        platformId: dto.platformId ?? null,
        month: dto.month,
        week: dto.week ?? null,
        fileName: file.originalname,
        fileHash,
        fileType: this.extOf(file.originalname),
        recordType: dto.recordType ?? 'summary',
        status: 'parsing',
        uploadedBy: user.userId,
      }),
    );

    const key = `${record.id}.${this.extOf(file.originalname)}`;
    const fileUrl = await this.storage.save(file.buffer, key, file.mimetype);
    await this.uploadRecords.update(record.id, { fileUrl });

    const fileSummary = await this.buildFileSummary(parsed.sheets, record.month, parsed.footer);
    // 文件角色（第十八轮 §三）：由表头指纹识别，区分 ERP/平台账单/云仓等
    const primarySheet = parsed.sheets[0];
    const primaryDetection = primarySheet ? detectFileType(primarySheet.headers) : { fileType: 'unknown', platformCode: null };
    await this.uploadRecords.update(record.id, { detectedType: primaryDetection.fileType });
    // 用户选择的平台 vs 自动识别平台冲突（§2.2：人工选择优先，冲突需提示）
    const selectedPlatform = record.platformId != null
      ? await this.platforms.findOne({ where: { id: record.platformId } })
      : null;
    const platformConflict =
      selectedPlatform != null && primaryDetection.platformCode != null && selectedPlatform.code !== primaryDetection.platformCode;
    return {
      uploadId: record.id,
      status: 'parsing',
      fileSummary,
      fileRole: fileRoleFromType(primaryDetection.fileType),
      detectedFileType: primaryDetection.fileType,
      detectedPlatformCode: primaryDetection.platformCode,
      selectedPlatformCode: selectedPlatform?.code ?? null,
      platformConflict,
      sheets: parsed.sheets.map((s) => ({
        name: s.name,
        headers: s.headers,
        mapping: autoMapFields(s.headers),
        detection: detectFileType(s.headers),
        fileRole: fileRoleFromType(detectFileType(s.headers).fileType),
        rowCount: s.rows.length,
        preview: s.rows.slice(0, 10),
      })),
    };
  }

  /** 导入预览汇总：识别类型、账期、平台拆分、明细/控制金额与重复记录数 */
  private async buildFileSummary(
    sheets: Array<{ name: string; headers: string[]; rows: Record<string, any>[]; raw?: any[][] }>,
    month: string,
    footer?: { income?: number; expense?: number; incomeCount?: number; expenseCount?: number } | null,
  ) {
    const detail = sheets.find((s) => detectFileType(s.headers).fileType === 'erp') ?? sheets[0];
    if (!detail) return null;
    const detection = detectFileType(detail.headers);

    // 明细金额合计（排除汇总行）
    const expressH = detail.headers.find((h) => ['快递价格', '快递费'].some((k) => h.includes(k)));
    const opH = detail.headers.find((h) => h.includes('操作费'));
    const platformH = detail.headers.find((h) => h.includes('平台名称') || h.includes('所属平台'));
    const logisticsNoH = detail.headers.find((h) => h.includes('物流单号'));
    const detailRows = detail.rows.filter((r) => {
      if (isSummaryRow(r)) return false;
      // 排除只有汇总数值、无物流单号/平台名的尾行（合计行）
      const hasNo = logisticsNoH ? String(r[logisticsNoH] ?? '').trim() !== '' : false;
      const hasPlatform = platformH ? String(r[platformH] ?? '').trim() !== '' : false;
      return hasNo || hasPlatform;
    });
    const detailExpressFee = detailRows.reduce((a, r) => a + toNumber(expressH ? r[expressH] : 0), 0);
    const detailOperationFee = detailRows.reduce((a, r) => a + toNumber(opH ? r[opH] : 0), 0);

    // 平台拆分统计（明细数 + 快递费 + 操作费，云仓唯一正确口径）
    const platforms = await this.platforms.find();
    const platformStat = new Map<number, { name: string; count: number; expressFee: number; operationFee: number }>();
    let pendingCount = 0;
    let pendingExpressFee = 0;
    let pendingOperationFee = 0;
    for (const r of detailRows) {
      const name = String(platformH ? r[platformH] ?? '' : '').trim();
      if (!name) continue;
      const pid = matchPlatformName(name, platforms);
      const express = toNumber(expressH ? r[expressH] : 0);
      const op = toNumber(opH ? r[opH] : 0);
      if (pid) {
        const s = platformStat.get(pid) ?? {
          name: platforms.find((p) => p.id === pid)!.name,
          count: 0,
          expressFee: 0,
          operationFee: 0,
        };
        s.count += 1;
        s.expressFee += express;
        s.operationFee += op;
        platformStat.set(pid, s);
      } else {
        pendingCount += 1;
        pendingExpressFee += express;
        pendingOperationFee += op;
      }
    }

    // 拦截入库费（Sheet3 只读，作附加操作费；默认按明细数占比分摊，分母含「其他」）
    const cloud = parseCloudBillSummary(sheets);
    const interceptFee = cloud?.interceptFee ?? 0;
    const totalLines = Array.from(platformStat.values()).reduce((a, s) => a + s.count, 0) + pendingCount;
    const platformList = Array.from(platformStat.entries()).map(([pid, s]) => {
      const alloc = totalLines > 0 ? (interceptFee * s.count) / totalLines : 0;
      return {
        platformId: pid,
        name: s.name,
        count: s.count,
        expressFee: Math.round(s.expressFee * 100) / 100,
        operationFee: Math.round(s.operationFee * 100) / 100,
        interceptAllocation: Math.round(alloc * 100) / 100,
        logisticsTotal: Math.round((s.expressFee + s.operationFee + alloc) * 100) / 100,
      };
    });

    // 重复记录：同月已有相同物流单号的云仓明细
    let duplicateCount = 0;
    if (logisticsNoH) {
      const existingNos = await this.erpOrders
        .createQueryBuilder('e')
        .select('e.logistics_no')
        .where('e.ship_month = :month AND e.logistics_no IS NOT NULL', { month })
        .getRawMany();
      const set = new Set(existingNos.map((r: any) => r.logistics_no));
      duplicateCount = detailRows.filter((r) => r[logisticsNoH] && set.has(String(r[logisticsNoH]))).length;
    }

    return {
      fileType: detection.fileType === 'erp' ? '云仓物流账单' : detection.fileType,
      month,
      detailExpressFee: Math.round(detailExpressFee * 100) / 100,
      detailOperationFee: Math.round(detailOperationFee * 100) / 100,
      interceptFee,
      platformList,
      pendingCount,
      pendingExpressFee: Math.round(pendingExpressFee * 100) / 100,
      pendingOperationFee: Math.round(pendingOperationFee * 100) / 100,
      duplicateCount,
      // 原始文件页脚控制数（CSV），用于完整性校验
      footerIncome: footer?.income ?? null,
      footerExpense: footer?.expense ?? null,
      footerIncomeCount: footer?.incomeCount ?? null,
      footerExpenseCount: footer?.expenseCount ?? null,
    };
  }

  async list(query: QueryUploadDto, user: AuthenticatedUser) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const qb = this.uploadRecords.createQueryBuilder('u');
    if (query.platformId) qb.andWhere('u.platform_id = :platformId', { platformId: query.platformId });
    if (query.month) qb.andWhere('u.month = :month', { month: query.month });
    if (user.platformIds.length) qb.andWhere('(u.platform_id IN (:...pids) OR u.platform_id IS NULL)', { pids: user.platformIds });

    qb.orderBy('u.created_at', 'DESC').skip((page - 1) * pageSize).take(pageSize);
    const [list, total] = await qb.getManyAndCount();

    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const data = list.map((r) => ({ ...r, platformName: nameMap.get(r.platformId ?? -1) ?? '自动识别' }));

    return { list: data, total, page, pageSize };
  }

  async detail(id: number) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    const { sheets } = await this.readLocalBill(record);
    return {
      ...record,
      sheets: sheets.map((s) => ({
        name: s.name,
        headers: s.headers,
        mapping: autoMapFields(s.headers),
        preview: s.rows.slice(0, 10),
      })),
    };
  }

  /**
   * 确认字段映射后入库。
   * - 支持多 sheet（sheetName 指定）
   * - 若映射了 platform 字段，按平台列自动分组（物流账单等）
   * - 分类账模式（category + income/expense/amount）：按类型自动归类，提现单独计
   * - 平面模式：固定列累加（支持多列，如"快递价格"+"操作费"）
   */
  async confirm(dto: ConfirmUploadDto, user?: AuthenticatedUser) {
    const record = await this.uploadRecords.findOne({ where: { id: dto.uploadId } });
    if (!record) throw new NotFoundException('上传记录不存在');

    // 已关账月份不允许再次导入（需先重新打开）
    await this.assertMonthOpen(record.month, record.platformId ?? undefined);

    // 防重复导入：相同文件 + 月份已「正式入账」过（返回原批次详情，便于纠错而非死循环）
    if (record.fileHash) {
      const dup = await this.uploadRecords.findOne({
        where: {
          fileHash: record.fileHash,
          month: record.month,
          status: 'success',
          computeStatus: 'formal',
        },
      });
      if (dup && dup.id !== record.id) {
        const dupPlatform = dup.platformId != null ? (await this.platforms.findOne({ where: { id: dup.platformId } }))?.name ?? `#${dup.platformId}` : '自动识别';
        throw new BadRequestException(
          `该文件已在批次 #${dup.id} 导入过（${dup.fileName}）\n当前识别：${dupPlatform} / ${dup.month} / ${dup.fileType}\n状态：${dup.status}。请在「上传记录」中查看或重新解析原批次，无需重复上传。`,
        );
      }
    }

    const { sheets, footer } = await this.readLocalBill(record);
    const sheet = dto.sheetName ? sheets.find((s) => s.name === dto.sheetName) : sheets[0];
    if (!sheet) throw new NotFoundException('工作表不存在');

    // 小红书三 Sheet 账单：一次确认同时解析 总览(仅校验) + 订单结算 + 其他服务款
    const xhsSheets = sheets.filter((s) => {
      const d = detectFileType(s.headers);
      return d.fileType === 'xiaohongshu' || d.fileType === 'xiaohongshu_service';
    });
    const isXhsMultiSheet = xhsSheets.length >= 2;

    const rows = sheet.rows;
    const m = dto.mapping;
    const overwrite = dto.overwrite !== false;

    const isCategory = !!m.category && (!!m.income || !!m.expense || !!m.amount);
    // 云仓物流账单/聚水潭订单/抖音保费等「明细型」文件只写明细表，不进入销售/支出汇总（避免把 SKU 列误当成产品名建产品）
    // 小红书多 Sheet 账单也跳过单表聚合（由 saveStandardData 分 Sheet 处理）
    const detection0 = detectFileType(sheet.headers);
    const skipAggregation = ['erp', 'jst_order', 'douyin_insurance', 'tmall_wechat', 'xiaohongshu_service'].includes(detection0.fileType) || isXhsMultiSheet;

    let groups: Array<{ platformId: number | null; productName?: string; rows: Record<string, any>[] }> = [];
    if (!skipAggregation) {
      if (m.platform && m.product) {
        groups = await this.groupByPlatformAndProduct(rows, m.platform, m.product);
      } else if (m.platform) {
        groups = await this.groupByPlatform(rows, m.platform);
      } else {
        groups = [{ platformId: record.platformId, rows }];
      }
    }

    const results: any[] = [];
    for (const g of groups) {
      const pid = g.platformId;
      if (!pid) continue;

      const customRules = await this.loadExpenseRules(pid);
      const productId = g.productName ? await this.resolveProductId(g.productName, pid) : null;

      let sales: any = null;
      let expense: any = null;
      let flags = { hasSales: false, hasAd: false, hasLogistics: false, hasOther: false };

      if (isCategory) {
        const agg = this.aggregateCategory(g.rows, m, customRules);
        if (agg.hasSales) {
          sales = {
            revenue: agg.revenue,
            refund: agg.refund,
            orders: 0,
            netRevenue: agg.revenue - agg.refund,
            avgOrderValue: 0,
          };
        }
        if (agg.hasSales || agg.hasExpense) {
          expense = {
            adCost: agg.ad,
            logisticsCost: agg.logistics,
            otherCost: agg.other,
            withdrawal: agg.withdrawal,
            totalExpense: agg.ad + agg.logistics + agg.other,
          };
        }
        flags = { hasSales: agg.hasSales, hasAd: agg.ad > 0, hasLogistics: agg.logistics > 0, hasOther: agg.other > 0 };
      } else {
        const hasSales = ['revenue', 'refund', 'orders', 'avgOrderValue'].some((f) => m[f]);
        const hasExpense = ['adCost', 'logisticsCost', 'otherCost', 'withdrawal', 'totalExpense'].some((f) => m[f]);

        if (hasSales) {
          const revenue = this.sumMapped(g.rows, m, 'revenue');
          const refund = this.sumMapped(g.rows, m, 'refund');
          const orders = Math.round(this.sumMapped(g.rows, m, 'orders'));
          sales = {
            revenue,
            refund,
            orders,
            netRevenue: revenue - refund,
            avgOrderValue: orders > 0 ? revenue / orders : 0,
          };
        }
        if (hasExpense) {
          const adCost = this.sumMapped(g.rows, m, 'adCost');
          const logisticsCost = this.sumMapped(g.rows, m, 'logisticsCost');
          const otherCost = this.sumMapped(g.rows, m, 'otherCost');
          const withdrawal = this.sumMapped(g.rows, m, 'withdrawal');
          const totalExpense = this.sumMapped(g.rows, m, 'totalExpense') || adCost + logisticsCost + otherCost;
          expense = { adCost, logisticsCost, otherCost, withdrawal, totalExpense };
        }
        flags = { hasSales, hasAd: !!m.adCost, hasLogistics: !!m.logisticsCost, hasOther: !!m.otherCost };
      }

      if (sales) {
        if (overwrite) {
          await this.salesData.delete({
            platformId: pid,
            productId: productId ?? IsNull(),
            month: record.month,
            week: record.week ?? IsNull(),
          });
        }
        await this.salesData.save(
          this.salesData.create({
            uploadId: record.id,
            platformId: pid,
            productId,
            month: record.month,
            week: record.week,
            ...sales,
          }),
        );
        results.push({ platformId: pid, ...sales });
      }

      if (expense) {
        if (overwrite) {
          await this.expenseData.delete({
            platformId: pid,
            productId: productId ?? IsNull(),
            month: record.month,
            week: record.week ?? IsNull(),
          });
        }
        await this.expenseData.save(
          this.expenseData.create({
            uploadId: record.id,
            platformId: pid,
            productId,
            month: record.month,
            week: record.week,
            ...expense,
          }),
        );
        results.push({ platformId: pid, ...expense });
      }

      await this.upsertDataStatus(pid, record.month, flags);
    }

    // 标准化数据：按识别类型写入 standard_flows / erp_orders
    // 小红书三 Sheet 账单：一次确认同时解析 总览(仅校验) + 订单结算 + 其他服务款
    let xhsCheck: any = null;
    if (isXhsMultiSheet) {
      for (const s of xhsSheets) {
        // 总览 Sheet 只作控制总额校验，不入账（与 reclassifyUpload 一致，避免重复计入结算明细）
        if (s.name === '总览' || (s.headers.some((h) => h.includes('项目')) && s.headers.some((h) => h.includes('金额')))) continue;
        await this.saveStandardData(record, s, autoMapFields(s.headers), sheets);
      }
      xhsCheck = await this.buildXiaohongshuCheck(record, sheets);
    } else {
      await this.saveStandardData(record, sheet, m, sheets);
    }
    // 订单匹配（幂等，每次导入后重跑；ERP 多平台文件在解析时已按平台拆分）
    if (record.platformId) {
      await this.runOrderMatching(record.platformId, record.month);
    }

    await this.uploadRecords.update(record.id, { status: 'success', rowCount: rows.length });
    const detection = detectFileType(sheet.headers);
    const note =
      detection.fileType === 'douyin_insurance'
        ? '已识别为「保费支出」拆分明细：动账明细中已含运费险汇总总额，本文件仅作订单级分摊依据，未重复计入利润。'
        : xhsCheck
        ? '小红书三 Sheet 已同时解析：Sheet1 总览仅作控制总额校验，Sheet2 订单结算、Sheet3 其他服务款入账。'
        : undefined;
    // 文件完整性校验：原始页脚控制数 vs 系统解析金额（只有 CSV 才有页脚控制数）
    const fileCheck = await this.buildFileCheck(record, footer);

    // 自动触发跨期核验（§4.3）：平台结算账单确认后，自动对上一月「待下月账单」的跨期订单重新匹配/计算/记录
    const PLATFORM_BILL_TYPES = ['pinduoduo', 'tmall', 'douyin', 'xiaohongshu'];
    if (record.platformId && PLATFORM_BILL_TYPES.includes(detection.fileType) && user) {
      try {
        await this.summaryService.triggerCrossPeriodVerification(record.platformId, record.month, user, `批次#${record.id}`);
      } catch (e) {
        // 自动核验失败不应阻塞账单确认本身
        this.logger.warn(`自动跨期核验失败：${(e as Error).message}`);
      }
    }

    return { success: true, sheet: sheet.name, results, note, fileCheck, xhsCheck };
  }

  /** 批次纠错：修改平台/月份后，用原始文件重新解析（作废旧解析结果、生成新版本），无需重新上传 */
  async reclassifyUpload(id: number, dto: { platformId?: number | null; month?: string; recordType?: string; computeStatus?: string }, user: AuthenticatedUser) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    if (dto.month) await this.assertMonthOpen(dto.month, dto.platformId ?? record.platformId ?? undefined);
    // 1. 更新平台/月份/文件角色/计算状态（verification=仅核验不入账，formal=正式入账，voided=已作废）
    if (dto.platformId !== undefined) await this.uploadRecords.update(id, { platformId: dto.platformId ?? null });
    if (dto.month) await this.uploadRecords.update(id, { month: dto.month });
    if (dto.recordType) await this.uploadRecords.update(id, { recordType: dto.recordType });
    if (dto.computeStatus) await this.uploadRecords.update(id, { computeStatus: dto.computeStatus });
    const updated = await this.uploadRecords.findOne({ where: { id } });
    if (!updated) throw new NotFoundException('上传记录不存在');
    // 1.5 保存已确认的云仓「其他」订单归并结果（pending=0），重新解析后恢复，避免已确认记录反复出现
    const resolvedCloud: any[] = await this.dataSource.query(
      `SELECT logistics_no, platform_id FROM erp_orders WHERE batch_id = ? AND pending = 0 AND logistics_no IS NOT NULL`,
      [id],
    );
    // 2. 作废该批次的旧解析结果
    await this.standardFlows.delete({ batchId: id } as any);
    await this.erpOrders.delete({ batchId: id });
    await this.jstOrderLines.delete({ batchId: id });
    await this.logisticsBills.delete({ batchId: id });
    await this.insuranceLines.delete({ batchId: id });
    // 3. 用原始文件重新解析（遍历各 sheet，按识别类型写入对应表；跳过「总览」等汇总控制 Sheet）
    const { sheets } = await this.readLocalBill(updated);
    for (const s of sheets) {
      const detection = detectFileType(s.headers);
      if (detection.fileType === 'unknown') continue;
      if (s.name === '总览' || (s.headers.some((h) => h.includes('项目')) && s.headers.some((h) => h.includes('金额')))) continue;
      await this.saveStandardData(updated, s, autoMapFields(s.headers), sheets);
    }
    // 3.5 恢复已确认的云仓订单归并结果（按物流单号匹配新解析行）
    for (const r of resolvedCloud) {
      await this.erpOrders.update(
        { batchId: id, logisticsNo: r.logistics_no },
        { pending: 0, platformId: r.platform_id != null ? Number(r.platform_id) : null },
      );
    }
    // 4. 计算状态为「仅核验不入账」：生成流水仅作追溯，不参与经营统计
    if (updated.computeStatus === 'verification') {
      await this.dataSource.query(
        `UPDATE standard_flows SET in_pnl = 0, source_file_role = '汇总核验',
           exclusion_reason = COALESCE(exclusion_reason, '汇总核验文件，不参与经营统计')
         WHERE batch_id = ? AND in_pnl = 1`,
        [id],
      );
    }
    await this.uploadRecords.update(id, { status: 'success', detectedType: detectFileType(sheets[0]?.headers ?? []).fileType });
    return { success: true, platformId: updated.platformId, month: updated.month, recordType: updated.recordType, computeStatus: updated.computeStatus };
  }

  /** 批次详情：原始文件名 + 识别角色 + 解析摘要 + 关联流水 */
  async uploadDetail(id: number) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    const { sheets } = await this.readLocalBill(record);
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const flowCount = await this.standardFlows.count({ where: { batchId: id } as any });
    const flowSum = await this.standardFlows
      .createQueryBuilder('f')
      .select('COALESCE(SUM(CASE WHEN f.std_amount>0 THEN f.std_amount ELSE 0 END),0)', 'income')
      .addSelect('COALESCE(SUM(CASE WHEN f.std_amount<0 THEN f.std_amount ELSE 0 END),0)', 'expense')
      .where('f.batch_id = :id', { id })
      .getRawOne();
    return {
      ...record,
      platformName: record.platformId != null ? nameMap.get(record.platformId) ?? '' : '自动识别',
      fileRole: fileRoleFromType(detectFileType(sheets[0]?.headers ?? []).fileType),
      detectedType: detectFileType(sheets[0]?.headers ?? []).fileType,
      sheets: sheets.map((s) => ({ name: s.name, headers: s.headers, rowCount: s.rows.length, fileRole: fileRoleFromType(detectFileType(s.headers).fileType) })),
      flowCount,
      parsedIncome: Math.round(Number(flowSum?.income ?? 0) * 100) / 100,
      parsedExpense: Math.round(Number(flowSum?.expense ?? 0) * 100) / 100,
    };
  }

  /** 继续确认：恢复一个「已解析但未确认」的批次，返回与 upload 相同的结果供前端继续字段映射确认 */
  async resumeUpload(id: number) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    const { sheets } = await this.readLocalBill(record);
    const primarySheet = sheets[0];
    const primaryDetection = primarySheet ? detectFileType(primarySheet.headers) : { fileType: 'unknown', platformCode: null };
    const selectedPlatform = record.platformId != null ? await this.platforms.findOne({ where: { id: record.platformId } }) : null;
    const platformConflict =
      selectedPlatform != null && primaryDetection.platformCode != null && selectedPlatform.code !== primaryDetection.platformCode;
    return {
      uploadId: record.id,
      status: record.status,
      fileSummary: null,
      fileRole: fileRoleFromType(primaryDetection.fileType),
      detectedFileType: primaryDetection.fileType,
      detectedPlatformCode: primaryDetection.platformCode,
      selectedPlatformCode: selectedPlatform?.code ?? null,
      platformConflict,
      sheets: sheets.map((s) => ({
        name: s.name,
        headers: s.headers,
        mapping: autoMapFields(s.headers),
        detection: detectFileType(s.headers),
        fileRole: fileRoleFromType(detectFileType(s.headers).fileType),
        rowCount: s.rows.length,
        preview: s.rows.slice(0, 10),
      })),
    };
  }

  /** 文件完整性校验：把本批次解析写入 standard_flows 的正/负金额与原始页脚控制数核对 */
  private async buildFileCheck(
    record: UploadRecord,
    footer?: { income?: number; expense?: number; incomeCount?: number; expenseCount?: number } | null,
  ) {
    if (!footer) return null;
    const rows = await this.standardFlows
      .createQueryBuilder('f')
      .select('COALESCE(SUM(CASE WHEN f.std_amount > 0 THEN f.std_amount ELSE 0 END),0)', 'income')
      .addSelect('COALESCE(SUM(CASE WHEN f.std_amount < 0 THEN f.std_amount ELSE 0 END),0)', 'expense')
      .addSelect('COUNT(*)', 'recordCount')
      .where('f.batch_id = :batchId', { batchId: record.id })
      .getRawOne();
    const parsedIncome = Number(rows?.income ?? 0);
    const parsedExpense = Number(rows?.expense ?? 0);
    const incomeDiff = Math.round((parsedIncome - (footer.income ?? 0)) * 100) / 100;
    const expenseDiff = Math.round((parsedExpense - (footer.expense ?? 0)) * 100) / 100;
    return {
      footerIncome: footer.income ?? 0,
      footerExpense: footer.expense ?? 0,
      footerIncomeCount: footer.incomeCount ?? null,
      footerExpenseCount: footer.expenseCount ?? null,
      parsedIncome: Math.round(parsedIncome * 100) / 100,
      parsedExpense: Math.round(parsedExpense * 100) / 100,
      parsedRecordCount: Number(rows?.recordCount ?? 0),
      incomeDiff,
      expenseDiff,
      status: Math.abs(incomeDiff) < 0.01 && Math.abs(expenseDiff) < 0.01 ? 'passed' : 'failed',
    };
  }

  /** 小红书三 Sheet 核验：Sheet3「其他服务款」明细汇总 vs Sheet1「总览」控制数（运费宝/寄件服务逐项核平） */
  private async buildXiaohongshuCheck(
    record: UploadRecord,
    sheets: Array<{ name: string; headers: string[]; rows: Record<string, any>[]; raw?: any[][] }>,
  ) {
    const overviewSheet = sheets.find((s) => {
      const d = detectFileType(s.headers);
      return d.fileType === 'xiaohongshu' && s.headers.some((h) => h.includes('项目')) && s.headers.some((h) => h.includes('金额'));
    });
    const serviceSheet = sheets.find((s) => detectFileType(s.headers).fileType === 'xiaohongshu_service');
    if (!overviewSheet || !serviceSheet) return null;
    const overview = parseXiaohongshuOverview(overviewSheet.rows);
    const flows = parseXiaohongshuServiceFees(serviceSheet.rows, 0, record.month);
    // Sheet3 按业务款项汇总（笔数 + 金额）
    const serviceTotals = new Map<string, { count: number; amount: number }>();
    for (const f of flows) {
      const cur = serviceTotals.get(f.rawType) ?? { count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += Number(f.stdAmount ?? 0);
      serviceTotals.set(f.rawType, cur);
    }
    const items = ['运费宝', '寄件服务'].map((name) => {
      const ov = overview.get(name) ?? 0;
      const sv = serviceTotals.get(name) ?? { count: 0, amount: 0 };
      const diff = Math.round((Number(ov) - sv.amount) * 100) / 100;
      return {
        name,
        overviewAmount: Math.round(Number(ov) * 100) / 100,
        detailAmount: Math.round(sv.amount * 100) / 100,
        detailCount: sv.count,
        diff,
        status: Math.abs(diff) < 0.01 ? '一致' : '待处理',
      };
    });
    // 未识别的其他业务款项（应进入待分类，不得被忽略）
    const unknownBiz = Array.from(serviceTotals.entries())
      .filter(([name]) => name !== '运费宝' && name !== '寄件服务')
      .map(([name, v]) => ({ name, count: v.count, amount: Math.round(v.amount * 100) / 100 }));
    return {
      items,
      unknownBiz,
      allPassed: items.every((i) => i.status === '一致'),
    };
  }

  /** 输入关键词自动归类并增加支出数据 */
  async manualExpense(dto: ManualExpenseDto, user: AuthenticatedUser) {
    if (!user.platformIds.includes(dto.platformId)) throw new ForbiddenException('无权操作该平台');

    const type = (dto.type || classifyExpenseKeyword(dto.keyword)) as
      | 'ad'
      | 'logistics'
      | 'withdrawal'
      | 'other';
    // 只写标准流水 standard_flows（汇总统一从 standard_flows 读取；旧的 expense_data 表已废弃、无任何读取，不再冗余写入）
    await this.standardFlows.save(
      this.standardFlows.create({
        batchId: null,
        platformId: dto.platformId,
        month: dto.month,
        direction: 'expense',
        stdAmount: -dto.amount,
        rawAmount: dto.amount,
        rawType: dto.keyword,
        categoryL1: type,
        categoryL2: classifySubcategory(type, dto.keyword),
        remark: dto.note ?? null,
        isTransfer: type === 'withdrawal' ? 1 : 0,
        inPnl: type === 'withdrawal' ? 0 : 1,
        createdBy: user.userId,
      }),
    );
    await this.upsertDataStatus(dto.platformId, dto.month, {
      hasSales: false,
      hasAd: type === 'ad',
      hasLogistics: type === 'logistics',
      hasOther: type === 'other',
    });

    return { keyword: dto.keyword, type, amount: dto.amount };
  }

  /** 批量手动录入支出 */
  async manualExpenseBatch(dto: ManualExpenseBatchDto, user: AuthenticatedUser) {
    const results: any[] = [];
    for (const item of dto.items) {
      results.push(
        await this.manualExpense(
          {
            platformId: dto.platformId,
            month: dto.month,
            keyword: item.keyword,
            amount: item.amount,
            type: item.type,
          },
          user,
        ),
      );
    }
    return results;
  }

  // ---------- 单品投流费用 ----------
  /** 单品投流费用列表（按月） */
  async listSkuAdCosts(month?: string) {
    const qb = this.skuAdCosts.createQueryBuilder('a').orderBy('a.id', 'DESC');
    if (month) qb.andWhere('a.month = :month', { month });
    const list = await qb.getMany();
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const productNameMap = new Map(products.map((p) => [p.id, p.name]));
    const skus = await this.dataSource.query(`SELECT id, sku FROM product_skus`);
    const skuMap = new Map(skus.map((s: any) => [s.id, s.sku]));
    return list.map((a) => ({
      ...a,
      platformName: a.platformId != null ? nameMap.get(a.platformId) ?? '' : '待确认',
      productNameResolved: a.productId != null ? productNameMap.get(a.productId) ?? '' : '',
      skuResolved: a.skuId != null ? skuMap.get(a.skuId) ?? '' : '',
    }));
  }

  /** 解析单品投流文件为待入库记录（不写库）。支持系统模板或拼多多原始商品推广报表。 */
  private async parseSkuAdCostRecords(file: Express.Multer.File, month?: string) {
    if (!file) throw new BadRequestException('请上传文件');
    const { sheets } = await parseBill(file.buffer, file.originalname);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('文件没有有效数据');

    // 账单月份优先用表单传入值，其次从文件名提取（兼容旧命名），都不行则用当前月
    const monthFromName = file.originalname.match(/(\d{4})(\d{2})(\d{2})/);
    const resolvedMonth = month && /^\d{4}-\d{2}$/.test(month)
      ? month
      : monthFromName
      ? `${monthFromName[1]}-${monthFromName[2]}`
      : new Date().toISOString().slice(0, 7);

    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');

    const platforms = await this.platforms.find();
    const products = await this.products.find();
    const skus: any[] = await this.dataSource.query(`SELECT id, sku, name, product_id FROM product_skus`);
    const skuBySku = new Map<string, any>(skus.map((s: any) => [String(s.sku).toLowerCase(), s]));
    const aliases: any[] = await this.dataSource.query(
      `SELECT platform_id, platform_sku, sku_id FROM sku_aliases WHERE sku_id IS NOT NULL`,
    );
    const aliasMap = new Map<string, number>(aliases.map((a: any) => [`${a.platform_id ?? ''}_${a.platform_sku}`, a.sku_id]));

    // 名称关键词匹配：把原始商品名标准化后按「品类 + 关键词」匹配已有标准产品（不静默建新产品）
    const prodById = new Map(products.map((p) => [p.id, p]));
    const matchProductByName = (name: string): { id: number; name: string } | null => {
      const norm = normalizeProductName(name);
      const cat = extractCategory(norm);
      if (!cat) return null;
      let best: { id: number; name: string; len: number } | null = null;
      for (const p of products) {
        const pn = normalizeProductName(p.name);
        if (!pn || extractCategory(pn) !== cat) continue; // 品类冲突不归入
        if (norm.includes(pn) || pn.includes(norm)) {
          if (!best || pn.length > best.len) best = { id: p.id, name: p.name, len: pn.length };
        }
      }
      return best ? { id: best.id, name: best.name } : null;
    };

    // 记录级去重键（§2.3）：平台 + 月份 + 推广账户 + 商品ID/名称 + 金额（已有记录跳过）
    const existingAdRows = await this.skuAdCosts.find({ where: { month: resolvedMonth } });
    const existingKeys = new Set(existingAdRows.map((a) => `${a.platformId ?? ''}|${a.account ?? ''}|${a.sku ?? ''}|${a.productName ?? ''}|${Number(a.amount ?? 0)}`));

    const col = (row: Record<string, any>, keys: string[]) => {
      const h = sheet.headers.find((x) => keys.some((k) => x.includes(k)));
      return h ? String(row[h] ?? '').trim() : '';
    };
    const num = (row: Record<string, any>, keys: string[]) => {
      const h = sheet.headers.find((x) => keys.some((k) => x.includes(k)));
      return h ? toNumber(row[h]) : 0;
    };

    // 拼多多商品推广报表：有「商品ID」+「总花费」字段
    const isPddReport = sheet.headers.some((h) => h.includes('商品ID')) && sheet.headers.some((h) => h.includes('总花费'));
    const records: Array<Partial<SkuAdCost>> = [];
    let rawTotal = 0;
    let duplicateCount = 0;
    let duplicateTotal = 0;

    if (isPddReport) {
      const month = resolvedMonth;
      const pdd = platforms.find((p) => p.code === 'pinduoduo');
      for (const row of sheet.rows) {
        const name = col(row, ['商品名称']);
        if (!name || name === '总计' || name.startsWith('注：')) continue; // 排除总计/说明行
        const productIdRaw = col(row, ['商品ID']);
        const promotion = col(row, ['推广名称', '推广单元']);
        const totalCost = num(row, ['总花费']);
        const dealCost = num(row, ['成交花费']);
        const tradeAmount = num(row, ['交易额']);
        // 投流金额 = 总花费优先，缺失回退成交花费；两者相同只计一次
        const amount = totalCost > 0 ? totalCost : dealCost;
        rawTotal += amount;
        // 商品ID 关联内部规格（SKU 别名）
        const skuId = aliasMap.get(`${pdd?.id ?? ''}_${productIdRaw}`) ?? null;
        const sku = skuId != null ? skus.find((s) => s.id === skuId) : null;
        // 无商品ID映射时，按商品名称关键词自动归到已有标准产品（不静默建新产品）
        let productId = sku ? sku.product_id : null;
        let productName = sku ? null : name;
        if (!sku && !productId) {
          const pm = matchProductByName(name);
          if (pm) { productId = pm.id; productName = null; }
        }
        // 记录级去重：平台 + 账户 + 商品ID + 金额
        const dupKey = `${pdd?.id ?? ''}|${promotion ?? ''}|${productIdRaw}|${amount}`;
        if (existingKeys.has(dupKey)) { duplicateCount++; duplicateTotal += amount; continue; }
        existingKeys.add(dupKey);
        records.push({
          month,
          platformId: pdd?.id ?? null,
          platformName: pdd?.name ?? '拼多多',
          productId,
          productName,
          skuId,
          sku: sku ? sku.sku : null,
          account: promotion || null,
          amount,
          note: `商品ID ${productIdRaw}${tradeAmount > 0 ? ` · 交易额 ${tradeAmount}` : ''}`,
          status: productId != null || skuId != null ? 'confirmed' : 'pending',
          source: 'file',
          batchId: null,
          fileHash,
        });
      }
    } else {
      // 系统统一模板
      for (const row of sheet.rows) {
        if (isSummaryRow(row)) continue;
        const month = col(row, ['月份']);
        const platformRaw = col(row, ['平台']);
        const account = col(row, ['推广账户', '账户']);
        const productRaw = col(row, ['产品大类', '产品', '产品名称']);
        const skuRaw = col(row, ['规格', 'SKU', '规格SKU']);
        const amount = num(row, ['投流金额', '金额']);
        const note = col(row, ['备注']);
        if (!amount) continue;
        if (!/^\d{4}-\d{2}$/.test(month)) continue;
        rawTotal += amount;

        const platformId = matchPlatformName(platformRaw, platforms);
        let product = products.find((p) => p.name === productRaw || p.code === productRaw) ?? null;
        // 精确名未命中时，按关键词标准化匹配已有产品
        if (!product && productRaw) {
          const pm = matchProductByName(productRaw);
          if (pm) product = prodById.get(pm.id) ?? null;
        }
        const skuMatch = skuRaw ? skuBySku.get(skuRaw.toLowerCase()) ?? null : null;
        const status = platformId == null && !productRaw && !skuRaw ? 'pending' : 'confirmed';

        // 记录级去重
        const dupKey = `${platformId ?? ''}|${account ?? ''}|${skuRaw ?? ''}|${productRaw ?? ''}|${amount}`;
        if (existingKeys.has(dupKey)) { duplicateCount++; duplicateTotal += amount; continue; }
        existingKeys.add(dupKey);

        records.push({
          month,
          platformId,
          platformName: platformRaw || null,
          productId: product?.id ?? null,
          productName: product ? null : (productRaw || null),
          skuId: skuMatch?.id ?? null,
          sku: skuRaw || null,
          account: account || null,
          amount,
          note: note || null,
          status,
          source: 'file',
          batchId: null,
          fileHash,
        });
      }
    }

    const recognizedTotal = records.reduce((a, r) => a + (r.amount ?? 0), 0);
    const beforeTotal = existingAdRows
      .filter((a) => a.status !== 'voided' && a.status !== 'conflict' && (a as any).voided !== 1)
      .reduce((a, r) => a + Number(r.amount ?? 0), 0);
    return {
      resolvedMonth,
      fileHash,
      isPddReport,
      records,
      rawTotal: Math.round(rawTotal * 100) / 100,
      recognizedTotal: Math.round(recognizedTotal * 100) / 100,
      duplicateCount,
      duplicateTotal: Math.round(duplicateTotal * 100) / 100,
      beforeTotal: Math.round(beforeTotal * 100) / 100,
      afterTotal: Math.round((beforeTotal + recognizedTotal) * 100) / 100,
    };
  }

  /** 预览单品投流导入（不写库）：原文件金额 / 识别金额 / 新增/重复/待映射 / 导入前后有效金额 */
  async previewSkuAdCosts(file: Express.Multer.File, month?: string) {
    const p = await this.parseSkuAdCostRecords(file, month);
    const dupFile = await this.skuAdCosts.findOne({ where: { month: p.resolvedMonth, fileHash: p.fileHash } });
    return {
      month: p.resolvedMonth,
      fileHash: p.fileHash,
      isPddReport: p.isPddReport,
      duplicate: !!dupFile,
      duplicateBatchId: dupFile ? dupFile.id : null,
      originalFileTotal: p.rawTotal,
      recognizedTotal: p.recognizedTotal,
      newCount: p.records.length,
      duplicateCount: p.duplicateCount,
      duplicateTotal: p.duplicateTotal,
      pending: p.records.filter((r) => r.status === 'pending').length,
      platformMatched: p.records.filter((r) => r.platformId != null).length,
      skuMatched: p.records.filter((r) => r.skuId != null).length,
      beforeTotal: p.beforeTotal,
      afterTotal: p.afterTotal,
    };
  }

  /** 导入单品投流费用文件（确认入账）：支持系统模板或拼多多原始商品推广报表（自动识别） */
  async importSkuAdCosts(file: Express.Multer.File, user: AuthenticatedUser, month?: string) {
    const p = await this.parseSkuAdCostRecords(file, month);
    // 同一文件防重复：文件 SHA256 已导入过该月则直接拒绝，避免重复累计
    const dupFile = await this.skuAdCosts.findOne({ where: { month: p.resolvedMonth, fileHash: p.fileHash } });
    if (dupFile) {
      return { imported: 0, pending: 0, platformMatched: 0, skuMatched: 0, isPddReport: p.isPddReport, totalAmount: 0, duplicate: true, message: `该文件已在 ${p.resolvedMonth} 导入过（批次 #${dupFile.id}），未重复累计` };
    }
    if (p.records.length) {
      await this.skuAdCosts.save(p.records.map((r) => this.skuAdCosts.create(r)));
    }
    return {
      imported: p.records.length,
      pending: p.records.filter((r) => r.status === 'pending').length,
      platformMatched: p.records.filter((r) => r.platformId != null).length,
      skuMatched: p.records.filter((r) => r.skuId != null).length,
      isPddReport: p.isPddReport,
      duplicateCount: p.duplicateCount,
      duplicateTotal: p.duplicateTotal,
      totalAmount: p.recognizedTotal,
      beforeTotal: p.beforeTotal,
      afterTotal: p.afterTotal,
    };
  }

  /** 名称关键词匹配已有标准产品（品类冲突不归入） */
  private matchProductByName(name: string, products: Product[]): { id: number; name: string } | null {
    const norm = normalizeProductName(name);
    const cat = extractCategory(norm);
    if (!cat) return null;
    let best: { id: number; name: string; len: number } | null = null;
    for (const p of products) {
      const pn = normalizeProductName(p.name);
      if (!pn || extractCategory(pn) !== cat) continue;
      if (norm.includes(pn) || pn.includes(norm)) {
        if (!best || pn.length > best.len) best = { id: p.id, name: p.name, len: pn.length };
      }
    }
    return best ? { id: best.id, name: best.name } : null;
  }

  /** 把待确认（productId 为空）的单品投流按商品名关键词自动归到已有标准产品（幂等） */
  async mapPendingAdByName(): Promise<{ mapped: number }> {
    const pending = await this.skuAdCosts.find({ where: { status: 'pending' } });
    const products = await this.products.find();
    let mapped = 0;
    for (const a of pending) {
      const pm = this.matchProductByName(a.productName ?? '', products);
      if (pm) {
        await this.skuAdCosts.update(a.id, { productId: pm.id, status: 'confirmed' });
        mapped++;
      }
    }
    return { mapped };
  }

  /** 手工添加单品投流（明确到平台/产品/SKU，保存后参与月度利润计算，来源=手工录入） */
  async saveSkuAdCost(dto: {
    id?: number;
    month: string;
    platformId?: number;
    account?: string;
    productId?: number;
    skuId?: number;
    productName?: string;
    sku?: string;
    amount: number;
    note?: string;
  }, user?: AuthenticatedUser) {
    const data = {
      month: dto.month,
      platformId: dto.platformId ?? null,
      account: dto.account ?? null,
      productId: dto.productId ?? null,
      skuId: dto.skuId ?? null,
      productName: dto.productName ?? null,
      sku: dto.sku ?? null,
      amount: dto.amount,
      note: dto.note ?? null,
      status: 'confirmed',
      source: 'manual',
      voided: 0,
      batchId: null,
      updatedBy: user?.userId ?? null,
    };
    if (dto.id) {
      // 手工记录可直接编辑；文件导入记录原始只读，需通过修正单调整
      const existing = await this.skuAdCosts.findOne({ where: { id: dto.id } });
      if (existing && existing.source === 'file') {
        throw new BadRequestException('文件导入的原始记录只读，请通过「修正单」调整金额/归属');
      }
      await this.skuAdCosts.update(dto.id, data);
      return this.skuAdCosts.findOne({ where: { id: dto.id } });
    }
    return this.skuAdCosts.save(this.skuAdCosts.create(data));
  }

  /** 作废单品投流（软作废，可恢复）：手工/文件记录均可作废，汇总只统计有效版本 */
  async removeSkuAdCost(id: number, user?: AuthenticatedUser) {
    const rec = await this.skuAdCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('记录不存在');
    await this.skuAdCosts.update(id, { status: 'voided', voided: 1, updatedBy: user?.userId ?? null });
    return { success: true };
  }

  /** 恢复已作废单品投流 */
  async recoverSkuAdCost(id: number, user?: AuthenticatedUser) {
    const rec = await this.skuAdCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('记录不存在');
    await this.skuAdCosts.update(id, { status: rec.status === 'voided' ? 'confirmed' : rec.status, voided: 0, updatedBy: user?.userId ?? null });
    return this.skuAdCosts.findOne({ where: { id } });
  }

  /** 投流待确认记录映射：选择产品/SKU 后确认，不改原始商品ID/账户/金额 */
  async resolveSkuAdCost(id: number, dto: { productId?: number | null; skuId?: number | null; status?: string }, user?: AuthenticatedUser) {
    const rec = await this.skuAdCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('记录不存在');
    await this.skuAdCosts.update(id, {
      productId: dto.productId ?? null,
      skuId: dto.skuId ?? null,
      status: dto.status ?? 'confirmed',
      voided: 0,
      updatedBy: user?.userId ?? null,
    });
    return this.skuAdCosts.findOne({ where: { id } });
  }

  /** 单品投流「修正单」：对文件导入的原始记录建立修正，覆盖产品归属/平台/月份/有效金额（原始记录不变） */
  async createSkuAdCorrection(dto: {
    skuAdCostId: number;
    month?: string;
    platformId?: number | null;
    productId?: number | null;
    skuId?: number | null;
    account?: string | null;
    amount: number;
    reason?: string;
    note?: string;
  }, user?: AuthenticatedUser) {
    const rec = await this.skuAdCosts.findOne({ where: { id: dto.skuAdCostId } });
    if (!rec) throw new NotFoundException('原始投流记录不存在');
    const before = {
      month: rec.month,
      platformId: rec.platformId,
      productId: rec.productId,
      skuId: rec.skuId,
      account: rec.account,
      amount: Number(rec.amount ?? 0),
    };
    const corr = this.skuAdCostCorrections.create({
      skuAdCostId: rec.id,
      month: dto.month ?? rec.month,
      platformId: dto.platformId !== undefined ? dto.platformId : rec.platformId,
      productId: dto.productId !== undefined ? dto.productId : rec.productId,
      skuId: dto.skuId !== undefined ? dto.skuId : rec.skuId,
      account: dto.account !== undefined ? dto.account : rec.account,
      amount: dto.amount,
      beforeJson: JSON.stringify(before),
      reason: dto.reason ?? null,
      note: dto.note ?? null,
      createdBy: user?.userId ?? null,
    });
    await this.skuAdCostCorrections.save(corr);
    return this.skuAdCostCorrections.findOne({ where: { id: corr.id } });
  }

  /** 单品投流修正单列表（修正历史，含修改前/后、原因、操作人、时间） */
  async listSkuAdCorrections(month?: string) {
    const qb = this.skuAdCostCorrections.createQueryBuilder('c').orderBy('c.id', 'DESC');
    if (month) qb.andWhere('c.month = :month', { month });
    const list = await qb.getMany();
    const platforms = await this.platforms.find();
    const pname = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const prodName = new Map(products.map((p) => [p.id, p.name]));
    const skus: any[] = await this.dataSource.query(`SELECT id, sku FROM product_skus`);
    const skuMap = new Map(skus.map((s: any) => [s.id, s.sku]));
    return list.map((c) => ({
      ...c,
      platformName: c.platformId != null ? pname.get(c.platformId) ?? '' : '',
      productName: c.productId != null ? prodName.get(c.productId) ?? '' : '',
      skuName: c.skuId != null ? skuMap.get(c.skuId) ?? '' : '',
      before: c.beforeJson ? JSON.parse(c.beforeJson) : null,
    }));
  }

  /** 撤销/纠错删除修正单（回到原始值） */
  async deleteSkuAdCorrection(id: number) {
    const rec = await this.skuAdCostCorrections.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('修正单不存在');
    await this.skuAdCostCorrections.delete(id);
    return { success: true };
  }

  // ---------- 上传模板 ----------
  async listTemplates(platformId?: number) {
    const where = platformId ? { platformId } : {};
    return this.templates.find({ where, order: { id: 'DESC' } });
  }

  async saveTemplate(dto: SaveTemplateDto, user: AuthenticatedUser) {
    return this.templates.save(
      this.templates.create({
        platformId: dto.platformId,
        name: dto.name,
        mapping: dto.mapping,
        createdBy: user.userId,
      }),
    );
  }

  async removeTemplate(id: number) {
    await this.templates.delete(id);
    return { success: true };
  }

  // ---------- 自定义分类规则 ----------
  async listExpenseRules() {
    return this.expenseRules.find({ order: { category: 'ASC', id: 'DESC' } });
  }

  async saveExpenseRule(category: string, keyword: string, platformId: number | undefined, user: AuthenticatedUser) {
    return this.expenseRules.save(
      this.expenseRules.create({
        category,
        keyword,
        platformId: platformId ?? null,
        createdBy: user.userId,
      }),
    );
  }

  async removeExpenseRule(id: number) {
    await this.expenseRules.delete(id);
    return { success: true };
  }

  private async loadExpenseRules(platformId?: number): Promise<Map<string, string>> {
    const rules = await this.expenseRules.find();
    const map = new Map<string, string>();
    for (const r of rules) {
      if (r.platformId && r.platformId !== platformId) continue;
      if (r.keyword) map.set(r.keyword, r.category);
    }
    return map;
  }

  // ---------- 财务类目树 ----------
  async listFinanceCategories() {
    return this.financeCategories.find({ order: { level: 'ASC', sortOrder: 'ASC', id: 'ASC' } });
  }

  async saveFinanceCategory(dto: CreateCategoryDto) {
    let level = 1;
    if (dto.parentId) {
      const parent = await this.financeCategories.findOne({ where: { id: dto.parentId } });
      level = (parent?.level ?? 1) + 1;
    }
    return this.financeCategories.save(
      this.financeCategories.create({
        platformId: dto.platformId ?? null,
        parentId: dto.parentId ?? null,
        name: dto.name,
        type: dto.type ?? 'expense',
        level,
        rollup: dto.rollup ?? null,
        sortOrder: 0,
      }),
    );
  }

  async removeFinanceCategory(id: number) {
    const cat = await this.financeCategories.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('类目不存在');
    // 系统内置标准归集项（rollup 非空，对应 销售收入/退款/投流/物流/其他/提现）不允许删除
    if (cat.rollup) {
      throw new BadRequestException('该标准归集项为系统内置项，不允许删除');
    }
    await this.financeCategories.delete(id);
    return { success: true };
  }

  async remove(id: number) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    await this.salesData.delete({ uploadId: id });
    await this.expenseData.delete({ uploadId: id });
    await this.standardFlows.delete({ batchId: id });
    await this.erpOrders.delete({ batchId: id });
    await this.jstOrderLines.delete({ batchId: id });
    // 云仓账单 + 拦截分摊也一并删除
    const bills = await this.logisticsBills.find({ where: { batchId: id } });
    for (const b of bills) await this.interceptAllocations.delete({ billId: b.id });
    await this.logisticsBills.delete({ batchId: id });
    await this.uploadRecords.delete(id);
    return { success: true };
  }

  /** 订单匹配：平台流水(订单号) ↔ ERP订单(平台订单号) */
  async runOrderMatching(platformId: number, month: string) {
    const flows = await this.standardFlows.find({ where: { platformId, month } });
    const erpOrders = await this.erpOrders.find({ where: { platformId } });
    const erpMap = new Map<string, number>();
    for (const o of erpOrders) {
      if (o.platformOrderNo) erpMap.set(o.platformOrderNo, o.id);
    }

    let withOrder = 0;
    let matched = 0;
    for (const flow of flows) {
      if (!flow.orderNo) continue;
      withOrder++;
      if (erpMap.has(flow.orderNo)) {
        await this.standardFlows.update(flow.id, {
          isMatched: 1,
          matchMethod: 'exact',
          matchConfidence: 'high',
        });
        matched++;
      }
    }
    return {
      totalFlows: flows.length,
      withOrder,
      matched,
      matchRate: withOrder > 0 ? matched / withOrder : null,
    };
  }

  /** 对账统计：匹配率、未分类、非损益、ERP口径 */
  async reconciliation(platformId: number, month: string) {
    const flows = await this.standardFlows.find({ where: { platformId, month } });
    const erpOrders = await this.erpOrders.find({ where: { platformId, shipMonth: month } });

    const matchedFlows = flows.filter((f) => f.isMatched === 1).length;
    const unclassifiedFlows = flows.filter((f) => f.categoryL1 == null).length;
    const unclassifiedAmount = flows
      .filter((f) => f.categoryL1 == null)
      .reduce((a, f) => a + Math.abs(f.stdAmount), 0);
    const transferAmount = flows
      .filter((f) => f.isTransfer === 1)
      .reduce((a, f) => a + Math.abs(f.stdAmount), 0);

    return {
      totalFlows: flows.length,
      matchedFlows,
      matchRate: flows.length > 0 ? matchedFlows / flows.length : null,
      unclassifiedFlows,
      unclassifiedAmount,
      transferAmount,
      erpOrderCount: erpOrders.length,
      erpQuantity: erpOrders.reduce((a, o) => a + o.baseQuantity, 0),
      erpExpressFee: erpOrders.reduce((a, o) => a + o.expressFee, 0),
      erpOperationFee: erpOrders.reduce((a, o) => a + o.operationFee, 0),
    };
  }

  /** 原始流水下钻：某平台某月的标准化流水明细（含来源文件/Sheet/行号/规则版本追溯） */
  async listFlows(platformId: number, month: string) {
    const flows = await this.standardFlows.find({
      where: { platformId, month },
      order: { id: 'DESC' },
    });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    // 来源文件（批次 → 上传记录文件名）
    const batchIds = Array.from(new Set(flows.map((f) => f.batchId).filter((v) => v != null))) as number[];
    const fileMap = new Map<number, string>();
    if (batchIds.length) {
      const records = await this.uploadRecords.find({ where: { id: In(batchIds) } });
      for (const r of records) fileMap.set(r.id, r.fileName);
    }
    return flows.map((f) => {
      // 二级类目为空时按原始类型现场推导，兼容历史数据
      const categoryL2 =
        f.categoryL2 ??
        classifySubcategory(f.categoryL1, [f.rawType, f.description, f.remark].filter(Boolean).join(' '));
      return {
        ...f,
        categoryL2,
        platformName: nameMap.get(f.platformId) ?? '',
        sourceFileName: f.batchId != null ? fileMap.get(f.batchId) ?? null : null,
      };
    });
  }

  /** 抖音保费子明细：71 条保单按动账流水号关联 39 笔主账扣款（只作追溯，不计费） */
  async listDouyinInsurance(month: string) {
    const lines = await this.insuranceLines.find({ order: { flowNo: 'ASC', id: 'ASC' } });
    // 主账保费扣款（standard_flows 里 抖音 的运费险/保费）
    const douyin = await this.platforms.findOne({ where: { code: 'douyin' } });
    const flows = douyin
      ? await this.standardFlows.find({ where: { platformId: douyin.id, month, categoryL1: 'logistics' } })
      : [];
    const flowMap = new Map(flows.map((f) => [f.flowNo, f]));
    const groups = new Map<string, { flowNo: string | null; amount: number; lines: DouyinInsuranceLine[] }>();
    for (const l of lines) {
      const key = l.flowNo ?? `_${l.id}`;
      const g = groups.get(key) ?? { flowNo: l.flowNo, amount: 0, lines: [] as DouyinInsuranceLine[] };
      g.amount += Number(l.amount ?? 0);
      g.lines.push(l);
      groups.set(key, g);
    }
    const mainFlows = flows.filter((f) => /保费|运费险/.test((f.rawType ?? '') + (f.description ?? '') + (f.remark ?? '')));
    return {
      month,
      lineCount: lines.length,
      totalAmount: Math.round(lines.reduce((a, l) => a + Number(l.amount ?? 0), 0) * 100) / 100,
      mainFlowCount: mainFlows.length,
      mainFlowAmount: Math.round(mainFlows.reduce((a, f) => a + Math.abs(Number(f.stdAmount ?? 0)), 0) * 100) / 100,
      matched: Array.from(groups.values()).map((g) => {
        const f = g.flowNo ? flowMap.get(g.flowNo) : null;
        return {
          flowNo: g.flowNo,
          mainAmount: f ? Math.abs(Number(f.stdAmount ?? 0)) : null,
          subAmount: Math.round(g.amount * 100) / 100,
          lineCount: g.lines.length,
          lines: g.lines,
        };
      }),
    };
  }

  /** 删除单条流水（仅限手工录入 batch_id 为空，用于删除录错的条目） */
  async removeFlow(flowId: number) {
    const flow = await this.standardFlows.findOne({ where: { id: flowId } });
    if (!flow) throw new NotFoundException('流水不存在');
    if (flow.batchId != null) throw new BadRequestException('只能删除手工录入的流水，导入批次的流水请撤销整个批次');
    await this.standardFlows.delete(flowId);
    return { success: true };
  }

  /** 拼多多充值/起件费记录列表（手工录入，含作废状态与操作人） */
  async listRecharges(month?: string) {
    const where: any = { categoryL2: '平台充值/起件费' };
    if (month) where.month = month;
    const flows = await this.standardFlows.find({ where, order: { id: 'DESC' } });
    const users = await this.dataSource.query(`SELECT id, username, real_name FROM users`);
    const uname = new Map(users.map((u: any) => [u.id, u.real_name || u.username]));
    return flows.map((f) => ({
      id: f.id,
      month: f.month,
      platformId: f.platformId,
      amount: Math.abs(Number(f.stdAmount ?? 0)),
      note: f.remark,
      voided: f.voided,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
      createdBy: f.createdBy,
      createdByName: f.createdBy != null ? uname.get(f.createdBy) ?? '' : '',
      updatedBy: f.updatedBy,
      updatedByName: f.updatedBy != null ? uname.get(f.updatedBy) ?? '' : '',
      voidedBy: f.voidedBy,
      voidedByName: f.voidedBy != null ? uname.get(f.voidedBy) ?? '' : '',
      voidedAt: f.voidedAt,
    }));
  }

  /** 编辑手工录入流水（月份/金额/备注），仅限 batch_id 为空的手工记录；已关账月份需先重新打开 */
  async editFlow(flowId: number, dto: { month?: string; amount?: number; note?: string }, user: AuthenticatedUser) {
    const flow = await this.standardFlows.findOne({ where: { id: flowId } });
    if (!flow) throw new NotFoundException('流水不存在');
    if (flow.batchId != null) throw new BadRequestException('只能编辑手工录入的流水');
    const targetMonth = dto.month ?? flow.month;
    await this.assertMonthOpen(targetMonth, flow.platformId ?? undefined);
    const patch: any = { updatedBy: user.userId, updatedAt: new Date() };
    if (dto.month) patch.month = dto.month;
    if (dto.amount != null) {
      const signed = flow.direction === 'income' ? Math.abs(dto.amount) : -Math.abs(dto.amount);
      patch.stdAmount = signed;
      patch.rawAmount = Math.abs(dto.amount);
    }
    if (dto.note !== undefined) patch.remark = dto.note;
    await this.standardFlows.update(flowId, patch);
    return this.standardFlows.findOne({ where: { id: flowId } });
  }

  /** 作废手工录入流水（保留审计，不物理删除；in_pnl=0 后不再计入汇总） */
  async voidFlow(flowId: number, user: AuthenticatedUser) {
    const flow = await this.standardFlows.findOne({ where: { id: flowId } });
    if (!flow) throw new NotFoundException('流水不存在');
    if (flow.batchId != null) throw new BadRequestException('只能作废手工录入的流水');
    await this.assertMonthOpen(flow.month, flow.platformId ?? undefined);
    await this.standardFlows.update(flowId, { voided: 1, inPnl: 0, voidedBy: user.userId, voidedAt: new Date(), updatedBy: user.userId, updatedAt: new Date() });
    return { success: true };
  }

  /** 恢复已作废的手工流水 */
  async recoverFlow(flowId: number, user: AuthenticatedUser) {
    const flow = await this.standardFlows.findOne({ where: { id: flowId } });
    if (!flow) throw new NotFoundException('流水不存在');
    await this.assertMonthOpen(flow.month, flow.platformId ?? undefined);
    await this.standardFlows.update(flowId, { voided: 0, inPnl: 1, voidedBy: null, voidedAt: null, updatedBy: user.userId, updatedAt: new Date() });
    return { success: true };
  }

  /** 人工归类某条流水，可选保存为以后自动使用的规则 */
  async reclassifyFlow(flowId: number, category: string, saveRule?: boolean) {
    const flow = await this.standardFlows.findOne({ where: { id: flowId } });
    if (!flow) throw new NotFoundException('流水不存在');
    const isTransfer = category === 'withdrawal';
    await this.standardFlows.update(flowId, {
      categoryL1: category,
      categoryL2: classifySubcategory(category, [flow.rawType, flow.description, flow.remark].filter(Boolean).join(' ')),
      isTransfer: isTransfer ? 1 : 0,
      inPnl: isTransfer ? 0 : 1,
    });
    if (saveRule && flow.rawType) {
      await this.expenseRules.save(
        this.expenseRules.create({
          category,
          keyword: flow.rawType,
          platformId: flow.platformId ?? null,
          createdBy: null,
        }),
      );
    }
    return { success: true };
  }

  /** 异常订单待确认列表（数量/金额异常，先不进入销量与销售额） */
  async listAnomalies() {
    const rows = await this.jstOrderLines
      .createQueryBuilder('j')
      .select('j.platform_id', 'platformId')
      .addSelect('j.sku', 'sku')
      .addSelect('MAX(j.product_name)', 'productName')
      .addSelect('SUM(j.quantity)', 'quantity')
      .addSelect('SUM(j.product_amount)', 'productAmount')
      .addSelect('SUM(j.seller_received)', 'sellerReceived')
      .addSelect('COUNT(*)', 'lineCount')
      .addSelect('COUNT(DISTINCT j.online_order_no)', 'orderCount')
      .where('j.anomaly = 1')
      .groupBy('j.platform_id')
      .addGroupBy('j.sku')
      .getRawMany();

    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return rows.map((r) => ({
      platformId: r.platformId != null ? Number(r.platformId) : null,
      platformName: r.platformId != null ? nameMap.get(Number(r.platformId)) ?? '' : '',
      sku: r.sku,
      productName: r.productName,
      lineCount: Number(r.lineCount ?? 0),
      orderCount: Number(r.orderCount ?? 0),
      quantity: Number(r.quantity ?? 0),
      productAmount: Number(r.productAmount ?? 0),
      sellerReceived: Number(r.sellerReceived ?? 0),
    }));
  }

  /** 确认某组异常记录计入销量/销售额（anomaly 置 0） */
  async resolveAnomaly(dto: { platformId?: number | null; sku: string; include: boolean }) {
    const where: any = { sku: dto.sku };
    if (dto.platformId != null) where.platformId = dto.platformId;
    await this.jstOrderLines.update(where, { anomaly: dto.include ? 0 : 1 });
    return { success: true };
  }

  /** 待分类流水列表（未命中规则的支出） */
  async unclassified(month?: string) {
    const qb = this.standardFlows.createQueryBuilder('f').where('f.category_l1 IS NULL');
    if (month) qb.andWhere('f.month = :month', { month });
    const [list, total] = await qb.orderBy('f.id', 'DESC').skip(0).take(200).getManyAndCount();
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return {
      list: list.map((f) => ({ ...f, platformName: nameMap.get(f.platformId) ?? '' })),
      total,
    };
  }

  /** 整批撤销：删除本批次数据并标记已撤销 */
  async revoke(id: number) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    await this.salesData.delete({ uploadId: id });
    await this.expenseData.delete({ uploadId: id });
    await this.standardFlows.delete({ batchId: id });
    await this.erpOrders.delete({ batchId: id });
    await this.jstOrderLines.delete({ batchId: id });
    const bills = await this.logisticsBills.find({ where: { batchId: id } });
    for (const b of bills) await this.interceptAllocations.delete({ billId: b.id });
    await this.logisticsBills.delete({ batchId: id });
    await this.uploadRecords.update(id, { status: 'revoked' });
    return { success: true };
  }

  /** 作废批次（软删除）：派生流水全部退出计算，保留审计可恢复 */
  async voidBatch(id: number, reason: string | undefined, user: AuthenticatedUser) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    await this.assertMonthOpen(record.month, record.platformId ?? undefined);
    await this.uploadRecords.update(id, { computeStatus: 'voided', status: 'success' });
    await this.dataSource.query(
      `UPDATE standard_flows SET in_pnl = 0, source_file_role = '已作废',
         exclusion_reason = ? WHERE batch_id = ?`,
      [`批次已作废${reason ? '：' + reason : ''}`, id],
    );
    return { success: true };
  }

  /** 恢复已作废批次 */
  async recoverBatch(id: number) {
    const record = await this.uploadRecords.findOne({ where: { id } });
    if (!record) throw new NotFoundException('上传记录不存在');
    await this.uploadRecords.update(id, { computeStatus: 'formal', status: 'success' });
    await this.dataSource.query(
      `UPDATE standard_flows SET in_pnl = 1, source_file_role = NULL, exclusion_reason = NULL
       WHERE batch_id = ? AND source_file_role = '已作废'`,
      [id],
    );
    return { success: true };
  }

  /** 平面模式：对某字段（可能映射了多个列）求和 */
  private sumMapped(rows: Record<string, any>[], m: Record<string, any>, field: string): number {
    const v = m[field];
    if (!v) return 0;
    const headers = Array.isArray(v) ? v : [v];
    return rows.reduce(
      (acc, row) => acc + headers.reduce((a, h) => a + toNumber(row[h]), 0),
      0,
    );
  }

  /** 分类账模式：收入列累加为销售收入，支出/动账金额按类型归类 */
  private aggregateCategory(
    rows: Record<string, any>[],
    m: Record<string, any>,
    customRules?: Map<string, string>,
  ) {
    const get = (f: string) => (m[f] ? (Array.isArray(m[f]) ? m[f] : [m[f]]) : []);
    const incomeH = get('income');
    const expenseH = get('expense');
    const amountH = get('amount');
    const catH = get('category')[0] ?? null;
    const detailH = get('detail')[0] ?? null;

    let revenue = 0;
    let refund = 0;
    let ad = 0;
    let logistics = 0;
    let other = 0;
    let withdrawal = 0;

    const addClassified = (cat: string, detail: string, amount: number) => {
      const t = classifyExpenseCategory(cat, detail, customRules);
      if (t === 'withdrawal') withdrawal += amount;
      else if (t === 'refund') refund += amount;
      else if (t === 'ad') ad += amount;
      else if (t === 'logistics') logistics += amount;
      else other += amount;
    };

    for (const row of rows) {
      const cat = catH ? String(row[catH] ?? '') : '';
      const detail = detailH ? String(row[detailH] ?? '') : '';
      if (isSummaryRow(row)) continue; // 跳过汇总行，避免重复计算
      revenue += incomeH.reduce((a, h) => a + toNumber(row[h]), 0);
      addClassified(cat, detail, expenseH.reduce((a, h) => a + toNumber(row[h]), 0));
      const amt = amountH.reduce((a, h) => a + toNumber(row[h]), 0);
      if (amt > 0) revenue += amt;
      else if (amt < 0) addClassified(cat, detail, -amt);
    }

    return {
      revenue,
      refund,
      ad,
      logistics,
      other,
      withdrawal,
      hasSales: incomeH.length > 0 || amountH.length > 0,
      hasExpense: expenseH.length > 0 || amountH.length > 0,
    };
  }

  private async groupByPlatform(
    rows: Record<string, any>[],
    platformField: string,
  ): Promise<Array<{ platformId: number | null; rows: Record<string, any>[] }>> {
    const platforms = await this.platforms.find();
    const map = new Map<number, Record<string, any>[]>();
    for (const row of rows) {
      const pid = matchPlatformName(String(row[platformField] ?? ''), platforms);
      if (pid) {
        if (!map.has(pid)) map.set(pid, []);
        map.get(pid)!.push(row);
      }
    }
    return Array.from(map.entries()).map(([platformId, rows]) => ({ platformId, rows }));
  }

  private async groupByPlatformAndProduct(
    rows: Record<string, any>[],
    platformField: string,
    productField: string,
  ): Promise<Array<{ platformId: number | null; productName: string; rows: Record<string, any>[] }>> {
    const platforms = await this.platforms.find();
    const map = new Map<string, { platformId: number | null; productName: string; rows: Record<string, any>[] }>();
    for (const row of rows) {
      const pid = matchPlatformName(String(row[platformField] ?? ''), platforms);
      const pname = String(row[productField] ?? '').trim();
      if (!pid || !pname) continue;
      const key = `${pid}_${pname}`;
      if (!map.has(key)) map.set(key, { platformId: pid, productName: pname, rows: [] });
      map.get(key)!.rows.push(row);
    }
    return Array.from(map.values());
  }

  /** 云仓「其他/无法识别」平台待确认列表（platform_id 为空且 pending=1） */
  async listCloudPending() {
    const rows = await this.erpOrders.find({ where: { pending: 1 } });
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    // 按 物流单号+平台单号 聚合
    const groups = new Map<string, any>();
    for (const r of rows) {
      const key = `${r.logisticsNo ?? ''}_${r.platformOrderNo ?? ''}`;
      const g = groups.get(key) ?? {
        batchId: r.batchId,
        logisticsNo: r.logisticsNo,
        platformOrderNo: r.platformOrderNo,
        productName: r.productName,
        count: 0,
        expressFee: 0,
        operationFee: 0,
        shipMonth: r.shipMonth,
      };
      g.count += 1;
      g.expressFee += Number(r.expressFee ?? 0);
      g.operationFee += Number(r.operationFee ?? 0);
      groups.set(key, g);
    }
    return Array.from(groups.values()).map((g) => ({
      ...g,
      amount: Math.round((g.expressFee + g.operationFee) * 100) / 100,
    }));
  }

  /** 确认云仓待确认行：归入某平台（platformId）或公司公共（public） */
  async resolveCloudPending(dto: {
    batchId?: number | null;
    logisticsNo?: string | null;
    platformOrderNo?: string | null;
    platformId?: number | null;
    public?: boolean;
  }) {
    const where: any = { pending: 1 };
    // 按稳定唯一键（物流单号+平台单号）归并，不带 batchId，避免同单据因重复上传分属不同批次而反复出现
    if (dto.logisticsNo) where.logisticsNo = dto.logisticsNo;
    if (dto.platformOrderNo) where.platformOrderNo = dto.platformOrderNo;
    if (!dto.logisticsNo && !dto.platformOrderNo && dto.batchId != null) where.batchId = dto.batchId;

    if (dto.public) {
      // 公共物流：platform_id 置空但 pending=0，不再进入待确认，也不摊到任何平台
      await this.erpOrders.update(where, { pending: 0, platformId: null });
    } else if (dto.platformId != null) {
      await this.erpOrders.update(where, { pending: 0, platformId: dto.platformId });
    } else {
      throw new BadRequestException('请选择归入平台或标记为公司公共');
    }
    return { success: true };
  }

  /** 某月的云仓费用确认单列表 */
  async listLogisticsBills(month?: string) {
    const qb = this.logisticsBills.createQueryBuilder('b').orderBy('b.id', 'DESC');
    if (month) qb.andWhere('b.month = :month', { month });
    const bills = await qb.getMany();
    const result: any[] = [];
    for (const b of bills) {
      const rows = await this.erpOrders.find({ where: { batchId: b.batchId } });
      let platformAmount = 0; // 快递费 + 操作费（唯一正确口径）
      let pendingAmount = 0;
      for (const r of rows) {
        const amt = Number(r.expressFee ?? 0) + Number(r.operationFee ?? 0);
        if (r.pending === 1 || r.platformId == null) pendingAmount += amt;
        else platformAmount += amt;
      }
      result.push({
        ...b,
        platformAmount: Math.round(platformAmount * 100) / 100,
        pendingAmount: Math.round(pendingAmount * 100) / 100,
        interceptFee: Number(b.interceptFee ?? 0),
      });
    }
    return result;
  }

  /** 云仓拦截费分摊：读取某批次的拦截费、当前分摊与各平台单量（供按单量比例/手工指定） */
  async getInterceptAllocation(billId: number) {
    const bill = await this.logisticsBills.findOne({ where: { id: billId } });
    if (!bill) throw new NotFoundException('云仓账单不存在');
    const allocs = await this.interceptAllocations.find({ where: { billId } });
    const orders = await this.erpOrders.find({ where: { batchId: bill.batchId, pending: 0 } });
    const platformCount = new Map<number, number>();
    for (const o of orders) {
      if (o.platformId != null) platformCount.set(o.platformId, (platformCount.get(o.platformId) ?? 0) + 1);
    }
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    return {
      billId,
      interceptFee: Number(bill.interceptFee ?? 0),
      allocatedAmount: Math.round(allocs.reduce((a, x) => a + Number(x.amount ?? 0), 0) * 100) / 100,
      allocations: allocs.map((a) => ({ platformId: a.platformId, platformName: nameMap.get(a.platformId) ?? '', amount: Number(a.amount) })),
      platformOrders: Array.from(platformCount.entries()).map(([pid, count]) => ({ platformId: pid, platformName: nameMap.get(pid) ?? '', count })),
    };
  }

  /** 保存云仓拦截费分摊（even=按单量比例 / manual=手工指定，合计须等于拦截费） */
  async saveInterceptAllocation(
    billId: number,
    dto: { method: 'even' | 'manual' | 'public'; allocations?: Array<{ platformId: number; amount: number }> },
  ) {
    const bill = await this.logisticsBills.findOne({ where: { id: billId } });
    if (!bill) throw new NotFoundException('云仓账单不存在');
    const interceptFee = Number(bill.interceptFee ?? 0);

    // 作公共物流：清空分摊
    if (dto.method === 'public') {
      await this.interceptAllocations.delete({ billId });
      return this.getInterceptAllocation(billId);
    }
    if (interceptFee <= 0) throw new BadRequestException('该批次没有拦截费');

    let rows: Array<{ platformId: number; amount: number }> = [];
    if (dto.method === 'even') {
      const counts = new Map<number, number>();
      const orders = await this.erpOrders.find({ where: { batchId: bill.batchId, pending: 0 } });
      for (const o of orders) {
        if (o.platformId != null) counts.set(o.platformId, (counts.get(o.platformId) ?? 0) + 1);
      }
      const total = Array.from(counts.values()).reduce((a, c) => a + c, 0);
      rows = Array.from(counts.entries()).map(([platformId, count]) => ({
        platformId,
        amount: Math.round((interceptFee * count) / total * 100) / 100,
      }));
    } else {
      rows = dto.allocations ?? [];
      const sum = rows.reduce((a, r) => a + (r.amount ?? 0), 0);
      if (Math.abs(sum - interceptFee) > 0.01) {
        throw new BadRequestException(`手工分摊合计必须等于拦截费 ${interceptFee}`);
      }
    }

    await this.interceptAllocations.delete({ billId });
    if (rows.length) {
      await this.interceptAllocations.save(rows.map((r) => this.interceptAllocations.create({ billId, ...r })));
    }
    return this.getInterceptAllocation(billId);
  }

  /** 加载当前生效的标准类目字典 + 映射规则（按优先级升序），供分类器使用 */
  private async loadCategoryContext() {
    const categories = await this.standardCategories.find({ where: { enabled: 1 } });
    const categoryMap = new Map(
      categories.map((c) => [
        c.code,
        { code: c.code, l1: c.l1, l2: c.l2, inProfit: c.inProfit, isTransfer: c.l1 === 'withdrawal' },
      ]),
    );
    const asOf = new Date().toISOString().slice(0, 10);
    const rules = await this.categoryMappingRules.find({ where: { enabled: 1 }, order: { priority: 'ASC' } });
    const dbRules = rules
      .filter((r) => (r.effectiveFrom == null || r.effectiveFrom <= asOf) && (r.effectiveTo == null || r.effectiveTo >= asOf))
      .map((r) => ({
        platformId: r.platformId,
        fileType: r.fileType,
        rawType: r.rawType,
        keywordPattern: r.keywordPattern,
        direction: r.direction,
        categoryCode: r.categoryCode,
        priority: r.priority,
        version: r.version,
      }));
    return { categoryMap, dbRules };
  }

  /** 记录唯一键：平台 + 文件类型 + 流水号/订单号 + 时间 + 金额 + 原始类型 + 方向 */
  private buildRecordKey(platformId: number, fileType: string, f: any): string | null {
    // 流水号规范化：去引号/空格，避免同一条流水因「引号包裹」差异导致唯一键不同而重复入账
    const flowNo = String(f.flowNo ?? '').replace(/^['"`]+|['"`]+$/g, '').trim();
    const parts = [String(platformId), fileType, flowNo, String(f.occurTime ?? ''), String(f.rawAmount ?? 0), String(f.rawType ?? ''), String(f.direction ?? '')].join('|');
    return crypto.createHash('sha256').update(parts).digest('hex').slice(0, 32);
  }

  /** 已关账月份禁止导入/改数据，需先重新打开（平台级关账或全局关账任一命中即拦截） */
  async assertMonthOpen(month: string, platformId?: number) {
    const closed = await this.monthStatuses.findOne({
      where: platformId != null
        ? [{ month, status: 'closed', platformId }, { month, status: 'closed', platformId: 0 }]
        : { month, status: 'closed' },
    });
    if (closed) throw new BadRequestException(`${month} 已关账，如需修改请先在「月度关账」重新打开该月份`);
  }

  /** 按识别出的文件类型，把原始行解析并写入标准流水/ERP 表 */
  private async saveStandardData(
    record: UploadRecord,
    sheet: any,
    mapping: Record<string, any>,
    sheets?: Array<{ name: string; headers: string[]; rows: Record<string, any>[]; raw?: any[][] }>,
  ) {
    try {
      const detection = detectFileType(sheet.headers);
      // 抖音「保费支出」是运费险的订单级拆分明细：只存保单子明细作追溯，不写入 standard_flows（金额总账以动账明细为准，避免重复计费）。
      if (detection.fileType === 'douyin_insurance') {
        const lines = parseDouyinInsuranceLines(sheet.rows);
        if (lines.length) {
          await this.insuranceLines.delete({ batchId: record.id });
          await this.insuranceLines.save(lines.map((l) => this.insuranceLines.create({ batchId: record.id, ...l })));
        }
        return;
      }
      // 抖音 39 列主账：动账金额为绝对值、动账方向决定符号，用专用解析器 + 走分类器
      if (detection.fileType === 'douyin' && sheet.headers.some((h) => h.includes('订单实付应结')) && sheet.headers.some((h) => h.includes('平台服务费'))) {
        const platform = await this.platforms.findOne({ where: { code: 'douyin' } });
        if (platform) {
          const { dbRules, categoryMap } = await this.loadCategoryContext();
          const customRules = await this.loadExpenseRules(platform.id);
          const parsed = parseDouyinDetail(sheet.rows, platform.id, record.month);
          if (parsed.length) {
            await this.standardFlows.delete({ batchId: record.id } as any);
            const toSave = parsed.map((f) => {
              // 解析器已直接归类的（货款结算入账/退款/寄件/保费/贴息）保留；未识别场景再走分类器
              let cat = { categoryL1: f.categoryL1, categoryL2: f.categoryL2, isTransfer: false, inPnl: true, ruleVersion: null as number | null };
              if (f.categoryL1 == null) {
                const c = classifyFlow({ ...f, platformId: platform.id, fileType: 'douyin' }, customRules, dbRules, categoryMap);
                cat = { categoryL1: c.categoryL1, categoryL2: c.categoryL2, isTransfer: c.isTransfer, inPnl: c.inPnl, ruleVersion: c.ruleVersion ?? null };
              }
              return {
                ...f,
                categoryL1: cat.categoryL1,
                categoryL2: cat.categoryL2,
                isTransfer: cat.isTransfer ? 1 : 0,
                inPnl: cat.inPnl ? 1 : 0,
                recordKey: this.buildRecordKey(platform.id, 'douyin', f),
                ruleVersion: cat.ruleVersion,
                sourceSheet: sheet.name ?? null,
              };
            });
            await this.standardFlows.save(toSave.map((f) => this.standardFlows.create({ batchId: record.id, ...f }) as any));
          }
        }
        return;
      }
      // 小红书「订单结算」Sheet：拆出收入(毛额)/退款/平台佣金/买手佣金/手续费，不再只存动账金额净额
      if (detection.fileType === 'xiaohongshu' && sheet.headers.some((h) => h.includes('平台佣金')) && sheet.headers.some((h) => h.includes('动账金额'))) {
        const platform = await this.platforms.findOne({ where: { code: 'xiaohongshu' } });
        if (platform) {
          const flows = parseXiaohongshuSettlement(sheet.rows, platform.id, record.month);
          if (flows.length) {
            // 幂等：只删除本 Sheet（订单结算）写入的流水，避免误删「其他服务款」Sheet 的流水
            await this.standardFlows.delete({ batchId: record.id, sourceSheet: sheet.name ?? null } as any);
            await this.standardFlows.save(flows.map((f) => this.standardFlows.create({ batchId: record.id, sourceSheet: sheet.name ?? null, ...f }) as any));
          }
        }
        return;
      }
      // 小红书 Sheet3「其他服务款」：运费宝→其他费用-运费宝、寄件服务→物流费用-平台寄件服务，新业务款项→待分类
      if (detection.fileType === 'xiaohongshu_service') {
        const platform = await this.platforms.findOne({ where: { code: 'xiaohongshu' } });
        if (platform) {
          const flows = parseXiaohongshuServiceFees(sheet.rows, platform.id, record.month);
          if (flows.length) {
            await this.standardFlows.delete({ batchId: record.id, sourceSheet: sheet.name ?? null } as any);
            const existing = await this.standardFlows
              .createQueryBuilder('f')
              .select('f.record_key')
              .where('f.platform_id = :pid AND f.month = :month AND f.record_key IS NOT NULL', { pid: platform.id, month: record.month })
              .getRawMany();
            const existingKeys = new Set(existing.map((r: any) => r.record_key));
            const toSave: any[] = [];
            for (const f of flows) {
              const recordKey = this.buildRecordKey(platform.id, 'xiaohongshu_service', f);
              if (recordKey && existingKeys.has(recordKey)) continue;
              const unclassified = f.categoryL1 == null;
              toSave.push({
                ...f,
                isTransfer: 0,
                inPnl: unclassified ? 0 : 1, // 新业务款项待分类，暂不计入经营收支
                recordKey,
                ruleVersion: null,
                sourceSheet: sheet.name ?? null,
              });
            }
            if (toSave.length) {
              await this.standardFlows.save(toSave.map((f) => ({ batchId: record.id, ...f })) as any);
            }
          }
        }
        return;
      }
      // 天猫微信支付账单：交易收款→销售、退款→退款、扣款→平台/其他费用，未识别→待分类
      if (detection.fileType === 'tmall_wechat') {
        const platform = await this.platforms.findOne({ where: { code: 'tmall' } });
        if (platform) {
          const flows = parseWechatPayment(sheet.rows, platform.id, record.month);
          if (flows.length) {
            await this.standardFlows.delete({ batchId: record.id, sourceSheet: sheet.name ?? null } as any);
            const existing = await this.standardFlows
              .createQueryBuilder('f')
              .select('f.record_key')
              .where('f.platform_id = :pid AND f.month = :month AND f.record_key IS NOT NULL', { pid: platform.id, month: record.month })
              .getRawMany();
            const existingKeys = new Set(existing.map((r: any) => r.record_key));
            const toSave: any[] = [];
            for (const f of flows) {
              const recordKey = this.buildRecordKey(platform.id, 'tmall_wechat', f);
              if (recordKey && existingKeys.has(recordKey)) continue;
              const unclassified = f.categoryL1 == null;
              toSave.push({
                ...f,
                isTransfer: 0,
                inPnl: unclassified ? 0 : 1,
                recordKey,
                ruleVersion: null,
                sourceSheet: sheet.name ?? '微信支付',
              });
            }
            if (toSave.length) {
              await this.standardFlows.save(toSave.map((f) => ({ batchId: record.id, ...f })) as any);
            }
          }
        }
        return;
      }
      // 聚水潭订单商品明细（新格式）：按平台站点/订单来源自动拆分，存订单商品行
      if (detection.fileType === 'jst_order') {
        const platforms = await this.platforms.find();
        const lines = parseJstOrderLines(sheet.rows, (name) => matchPlatformName(name, platforms));
        if (lines.length) {
          await this.jstOrderLines.delete({ batchId: record.id });
          await this.jstOrderLines.save(lines.map((o) => this.jstOrderLines.create({ batchId: record.id, ...o })));
        }
        return;
      }
      if (detection.fileType === 'erp') {
        const platforms = await this.platforms.find();
        let orders = parseErpOrders(
          sheet.rows,
          mapping,
          (name) => matchPlatformName(name, platforms),
          record.month,
        );
        if (orders.length) {
          // 幂等：同一批次重确认先删后写，避免累计
          await this.erpOrders.delete({ batchId: record.id });
          // 防重复：跳过本月已有相同物流单号的行（来自其它批次），避免重复计费
          const existingNos = await this.erpOrders
            .createQueryBuilder('e')
            .select('e.logistics_no')
            .where('e.ship_month = :month AND e.logistics_no IS NOT NULL', { month: record.month })
            .getRawMany();
          const nos = new Set(existingNos.map((r: any) => r.logistics_no));
          orders = orders.filter((o) => !o.logisticsNo || !nos.has(o.logisticsNo));
          await this.erpOrders.save(orders.map((o) => this.erpOrders.create({ batchId: record.id, ...o })));
        }
        // 云仓账单汇总（Sheet3）只作财务参考存档，不参与平台物流计算（口径=快递价格+操作费）
        const summary = parseCloudBillSummary(sheets ?? [sheet]);
        if (summary) {
          const interceptFee = Number(summary.interceptFee ?? 0);
          await this.logisticsBills.delete({ batchId: record.id });
          await this.logisticsBills.save(
            this.logisticsBills.create({
              batchId: record.id,
              month: record.month,
              totalOrders: summary.totalOrders ?? 0,
              expressFee: summary.expressFee ?? 0,
              orderNoFee: summary.orderNoFee ?? 0,
              expressPayable: summary.expressPayable ?? 0,
              operationFee: summary.operationFee ?? 0,
              interceptFee,
              actualPayable: Number(summary.actualPayable ?? 0),
              unitFee: summary.unitFee ?? 0,
              allocatedAmount: 0,
              diff: 0,
              status: 'confirmed',
            }),
          );
          // 拦截入库费默认按当月各平台 Sheet1 发货明细数占比分摊（分母含「其他」）
          const bill = await this.logisticsBills.findOne({ where: { batchId: record.id } });
          if (bill && interceptFee > 0) {
            await this.interceptAllocations.delete({ billId: bill.id });
            const counts = new Map<number, number>();
            let totalLines = 0;
            for (const o of orders) {
              totalLines += 1;
              if (o.platformId != null && o.pending !== 1) {
                counts.set(o.platformId, (counts.get(o.platformId) ?? 0) + 1);
              }
            }
            if (totalLines > 0 && counts.size) {
              await this.interceptAllocations.save(
                Array.from(counts.entries()).map(([platformId, count]) =>
                  this.interceptAllocations.create({
                    billId: bill.id,
                    platformId,
                    amount: Math.round((interceptFee * count) / totalLines * 100) / 100,
                  }),
                ),
              );
            }
          }
        }
      } else if (detection.fileType !== 'unknown') {
        const { dbRules, categoryMap } = await this.loadCategoryContext();
        // 单平台账单：record.platformId 为空时按识别出的 platformCode 自动回填，避免误判为「无平台」被跳过
        let resolvedPlatformId = record.platformId;
        if (resolvedPlatformId == null && detection.platformCode) {
          const p = await this.platforms.findOne({ where: { code: detection.platformCode } });
          resolvedPlatformId = p?.id ?? null;
        }
        const groups = mapping.platform
          ? await this.groupByPlatform(sheet.rows, mapping.platform)
          : [{ platformId: resolvedPlatformId, rows: sheet.rows }];
        for (const g of groups) {
          if (!g.platformId) continue;
          const flows = parseStandardFlows(g.rows, mapping, g.platformId, record.month);
          if (flows.length) {
            // 记录唯一键去重：平台 + 文件类型 + 流水号 + 时间 + 金额 + 原始类型 + 方向
            const existing = await this.standardFlows
              .createQueryBuilder('f')
              .select('f.record_key')
              .where('f.platform_id = :pid AND f.month = :month AND f.record_key IS NOT NULL', { pid: g.platformId, month: record.month })
              .getRawMany();
            const existingKeys = new Set(existing.map((r: any) => r.record_key));
            const customRules = await this.loadExpenseRules(g.platformId);
            const toSave: any[] = [];
            for (const f of flows) {
              const recordKey = this.buildRecordKey(g.platformId, detection.fileType, f);
              if (recordKey && existingKeys.has(recordKey)) continue; // 重复记录跳过
              const c = classifyFlow(
                { ...f, platformId: g.platformId, fileType: detection.fileType },
                customRules,
                dbRules,
                categoryMap,
              );
              toSave.push({
                ...f,
                categoryL1: c.categoryL1,
                categoryL2: c.categoryL2,
                isTransfer: c.isTransfer ? 1 : 0,
                inPnl: c.inPnl ? 1 : 0,
                recordKey,
                ruleVersion: c.ruleVersion ?? null,
                sourceSheet: sheet.name ?? null,
              });
            }
            if (toSave.length) {
              await this.standardFlows.save(toSave.map((f) => ({ batchId: record.id, ...f })) as any);
            }
          }
        }
      }
    } catch (e) {
      // 标准化解析失败不阻断聚合主流程
      console.error('标准化解析失败: ' + (e as Error).message);
    }
  }

  private async resolveProductId(name: string, platformId: number): Promise<number> {
    let product = await this.products.findOne({ where: { name, platformId } });
    if (!product) {
      product = await this.products.save(
        this.products.create({ name, spec: null, cost: 0, price: 0, packingCost: 0, platformId, status: 1 }),
      );
    }
    return product.id;
  }

  private async upsertDataStatus(
    platformId: number,
    month: string,
    flags: { hasSales: boolean; hasAd: boolean; hasLogistics: boolean; hasOther: boolean },
  ) {
    const type = this.dataSource.options.type;

    if (type === 'mysql' || type === 'mariadb') {
      // MySQL：原子 upsert，多人同时上传时不会互相覆盖
      await this.dataSource.query(
        `INSERT INTO data_status (platform_id, month, has_sales, has_ad, has_logistics, has_other)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           has_sales = has_sales OR VALUES(has_sales),
           has_ad = has_ad OR VALUES(has_ad),
           has_logistics = has_logistics OR VALUES(has_logistics),
           has_other = has_other OR VALUES(has_other)`,
        [
          platformId,
          month,
          flags.hasSales ? 1 : 0,
          flags.hasAd ? 1 : 0,
          flags.hasLogistics ? 1 : 0,
          flags.hasOther ? 1 : 0,
        ],
      );
      return;
    }

    // SQLite（本地调试）：读-合并-写
    const repo = this.dataSource.getRepository(DataStatus);
    const existing = await repo.findOne({ where: { platformId, month } });
    const merged = {
      hasSales: (existing?.hasSales ?? 0) || (flags.hasSales ? 1 : 0),
      hasAd: (existing?.hasAd ?? 0) || (flags.hasAd ? 1 : 0),
      hasLogistics: (existing?.hasLogistics ?? 0) || (flags.hasLogistics ? 1 : 0),
      hasOther: (existing?.hasOther ?? 0) || (flags.hasOther ? 1 : 0),
    };
    if (existing) await repo.update(existing.id, merged);
    else await repo.save(repo.create({ platformId, month, ...merged }));
  }

  private readLocalBill(record: UploadRecord) {
    const ext = record.fileType || this.extOf(record.fileName);
    const filePath = join(process.cwd(), 'uploads', `${record.id}.${ext}`);
    const buffer = readFileSync(filePath);
    return parseBill(buffer, record.fileName);
  }

  private extOf(filename: string): string {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop()!.toLowerCase() : 'xlsx';
  }
}

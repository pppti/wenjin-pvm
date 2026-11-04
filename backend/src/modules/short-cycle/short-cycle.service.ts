import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { ShortCycleOrder } from '../../database/entities/short-cycle-order.entity';
import { ShortCycleAdCost } from '../../database/entities/short-cycle-ad-cost.entity';
import { ShortCycleNoAd } from '../../database/entities/short-cycle-no-ad.entity';
import { ShortCycleUpload } from '../../database/entities/short-cycle-upload.entity';
import { Platform } from '../../database/entities/platform.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { Product } from '../../database/entities/product.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { ShortCycleAdCorrection } from '../../database/entities/short-cycle-ad-correction.entity';
import { ShortCycleLogistics } from '../../database/entities/short-cycle-logistics.entity';
import { StorageService } from '../storage/storage.service';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { parseBill } from '../uploads/bill-parser.util';
import { detectFileType, parseJstOrderLines } from '../uploads/standard-parser.util';
import { matchPlatformName } from '../uploads/field-mapping.util';
import { normalizeProductName, extractCategory } from '../simulation/sku-suggestion.util';

@Injectable()
export class ShortCycleService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ShortCycleOrder) private readonly orders: Repository<ShortCycleOrder>,
    @InjectRepository(ShortCycleAdCost) private readonly adCosts: Repository<ShortCycleAdCost>,
    @InjectRepository(ShortCycleNoAd) private readonly noAds: Repository<ShortCycleNoAd>,
    @InjectRepository(ShortCycleUpload) private readonly uploads: Repository<ShortCycleUpload>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductSku) private readonly productSkus: Repository<ProductSku>,
    @InjectRepository(SkuAlias) private readonly skuAliases: Repository<SkuAlias>,
    @InjectRepository(ShortCycleAdCorrection) private readonly adCorrections: Repository<ShortCycleAdCorrection>,
    @InjectRepository(ShortCycleLogistics) private readonly logistics: Repository<ShortCycleLogistics>,
    private readonly storage: StorageService,
  ) {}

  /** 中文文件名修复：multer 常以 latin1 接收浏览器 UTF-8 文件名，转回 UTF-8 避免乱码 */
  private utf8Name(raw: string): string {
    if (!raw) return raw;
    const ascii = /^[\x20-\x7e]+$/.test(raw);
    if (ascii) return raw;
    const decoded = Buffer.from(raw, 'latin1').toString('utf8');
    // 转换后若出现替换字符说明原串本就不是 latin1 乱码，回退原文
    return decoded.includes('�') ? raw : decoded;
  }

  private normOrderNo(raw: string): string {
    return String(raw ?? '')
      .split(/[,，;；]/)
      .map((s) => s.replace(/^\d+:/, '').replace(/['"`\s]/g, '').trim())
      .filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i)[0] ?? String(raw ?? '').trim();
  }

  private orderKey(platformId: number | null, orderNo: string, sku: string): string {
    return crypto.createHash('sha256').update(`${platformId}|${this.normOrderNo(orderNo)}|${sku ?? ''}`).digest('hex').slice(0, 32);
  }

  /** 上传聚水潭订单表（自动拆分四个平台；更新模式：新增/更新/重复未变化） */
  async uploadOrders(file: Express.Multer.File, periodStart: string, periodEnd: string, user: AuthenticatedUser) {
    if (!file) throw new BadRequestException('请上传聚水潭订单文件');
    const { sheets } = await parseBill(file.buffer, file.originalname);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('文件没有有效数据');
    const platforms = await this.platforms.find();
    const lines = parseJstOrderLines(sheet.rows, (name) => matchPlatformName(name, platforms));

    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const fileName = this.utf8Name(file.originalname);

    // 内容指纹去重（§3.4）：同一内容文件重复上传（含改名）不生成新有效批次，直接定位原批次
    const dup = await this.uploads.findOne({ where: { fileHash, periodStart, periodEnd, fileType: 'jst' } });
    if (dup) {
      return {
        success: true,
        duplicate: true,
        existingBatchId: dup.id,
        existingFileName: dup.fileName,
        total: lines.length,
        added: 0,
        updated: 0,
        unchanged: dup.unchangedCount,
        unmapped: 0,
        message: `该文件内容与批次 #${dup.id} 相同，未生成新批次`,
      };
    }

    let added = 0;
    let updated = 0;
    let unchanged = 0;
    let unmapped = 0;
    const platformOrderCount: Record<string, number> = {};

    // 保存原始文件供后续重新解析
    const fileUrl = await this.storage.save(file.buffer, `sc-jst-${Date.now()}-${fileName}`, file.mimetype);

    // 先建上传批次，订单行记录 batchId 供追溯
    const rec = await this.uploads.save(this.uploads.create({
      periodStart,
      periodEnd,
      fileName,
      fileHash,
      fileUrl,
      fileType: 'jst',
      platformId: null,
      rowCount: 0,
      addedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      uploadedBy: user.userId,
    }));

    for (const l of lines) {
      const pid = l.platformId ?? null;
      const orderNo = String(l.onlineOrderNo ?? '');
      const sku = String(l.sku ?? '');
      if (!orderNo) { unmapped++; continue; }
      if (pid != null) platformOrderCount[pid] = (platformOrderCount[pid] ?? 0) + 1;

      const key = this.orderKey(pid, orderNo, sku);
      const data = {
        periodStart,
        periodEnd,
        platformId: pid,
        onlineOrderNo: this.normOrderNo(orderNo),
        sku: sku || null,
        productName: l.productName ?? null,
        quantity: Number(l.quantity ?? 0),
        sellerReceived: Number(l.sellerReceived ?? 0),
        buyerPaid: Number(l.buyerPaid ?? 0),
        productAmount: Number(l.productAmount ?? 0),
        orderRefundAmount: Number(l.orderRefundAmount ?? 0),
        orderTime: l.orderTime ?? null,
        batchId: rec.id,
      };
      const existing = await this.orders.findOne({ where: { uniqueKey: key } });
      if (!existing) {
        await this.orders.save(this.orders.create({ ...data, uniqueKey: key }));
        added++;
      } else {
        const changed = Math.abs(existing.sellerReceived - data.sellerReceived) > 0.005
          || Math.abs(existing.orderRefundAmount - data.orderRefundAmount) > 0.005
          || existing.quantity !== data.quantity
          || existing.onlineOrderNo !== data.onlineOrderNo;
        if (changed) {
          await this.orders.update(existing.id, data);
          updated++;
        } else {
          unchanged++;
        }
      }
    }

    // 回写批次统计
    await this.uploads.update(rec.id, {
      rowCount: lines.length,
      addedCount: added,
      updatedCount: updated,
      unchangedCount: unchanged,
    });

    return {
      success: true,
      uploadId: rec.id,
      fileDateRange: null,
      total: lines.length,
      added,
      updated,
      unchanged,
      unmapped,
      platformOrders: platformOrderCount,
    };
  }

  /** 解析投流文件为待入库行（不写库）。支持拼多多「商品推广_账户汇总」报表（成交花费/交易额）与系统模板。 */
  private async parseAdRows(file: Express.Multer.File, platformId: number) {
    if (!file) throw new BadRequestException('请上传投流文件');
    const { sheets } = await parseBill(file.buffer, file.originalname);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('文件没有有效数据');

    const products: any[] = await this.dataSource.query(`SELECT id, name FROM products`);
    const skus: any[] = await this.dataSource.query(`SELECT id, sku, product_id FROM product_skus`);
    const skuBySku = new Map(skus.map((s: any) => [String(s.sku).toLowerCase(), s]));
    const aliases: any[] = await this.dataSource.query(`SELECT platform_id, platform_sku, product_id, sku_id FROM sku_aliases WHERE status = 'mapped'`);

    const resolveProduct = (pid: number | null, raw: string): number | null => {
      if (!raw) return null;
      const a = aliases.find((x) => x.platform_id === pid && x.platform_sku === raw);
      if (a?.product_id) return a.product_id;
      const s = skuBySku.get(raw.toLowerCase());
      if (s) return s.product_id;
      // 名称关键词匹配：标准化后按「品类 + 关键词」匹配标准产品（品类冲突不归入）
      const norm = normalizeProductName(raw);
      const cat = extractCategory(norm);
      if (cat) {
        let best: { id: number; len: number } | null = null;
        for (const p of products) {
          const pn = normalizeProductName(p.name);
          if (!pn || extractCategory(pn) !== cat) continue;
          if (norm.includes(pn) || pn.includes(norm)) {
            if (!best || pn.length > best.len) best = { id: p.id, len: pn.length };
          }
        }
        if (best) return best.id;
      }
      return null;
    };

    // 列名子串匹配：兼容「成交花费(元)」「总花费」「花费」等不同拼多多报表列名
    const col = (row: any, keys: string[]): string => {
      const h = sheet.headers.find((x) => keys.some((k) => String(x).includes(k)));
      return h ? String(row[h] ?? '').trim() : '';
    };
    const num = (row: any, keys: string[]): number => {
      const h = sheet.headers.find((x) => keys.some((k) => String(x).includes(k)));
      if (!h) return 0;
      const n = Number(String(row[h] ?? '').replace(/[,，]/g, ''));
      return isNaN(n) ? 0 : n;
    };

    const rows: any[] = [];
    let rawTotal = 0;
    let mapped = 0;
    let pending = 0;
    for (const row of sheet.rows) {
      const productName = col(row, ['商品名称', '推广商品', '产品']);
      const rawProductId = col(row, ['商品ID', '推广商品ID']);
      // 排除总计/合计/说明行
      if ((!productName || productName === '总计' || productName === '合计' || productName.startsWith('注')) && !rawProductId) continue;
      const account = col(row, ['推广账户', '推广名称', '账户', '推广计划']);
      // 投流金额：总花费优先 → 成交花费 → 花费/消耗
      const totalCost = num(row, ['总花费']);
      const dealCost = num(row, ['成交花费']);
      const amount = totalCost > 0 ? totalCost : dealCost > 0 ? dealCost : num(row, ['投流费', '花费', '消耗']);
      if (!amount && !rawProductId && !productName) continue;
      rawTotal += amount;
      const productId = resolveProduct(platformId, rawProductId || productName) ?? null;
      if (productId != null) mapped++; else pending++;
      rows.push({ amount, productId, productName: productName || rawProductId || null, account: account || null, rawProductId });
    }
    return { rows, rawTotal: Math.round(rawTotal * 100) / 100, mapped, pending, isPddReport: sheet.headers.some((h) => String(h).includes('商品ID') || String(h).includes('总花费') || String(h).includes('成交花费')) };
  }

  /** 该周期该平台当前有效投流合计（修正单覆盖 + 排除作废） */
  private async effectiveAdTotal(periodStart: string, periodEnd: string, platformId: number): Promise<number> {
    const rows = await this.resolveShortCycleAdCosts(periodStart, periodEnd, platformId);
    return Math.round(rows.reduce((s, r) => s + Number(r.amount ?? 0), 0) * 100) / 100;
  }

  /** 预览投流上传（不写库）：原文件金额 / 识别金额 / 最终有效金额 / 新增/重复/待映射 */
  async previewAd(file: Express.Multer.File, periodStart: string, periodEnd: string, platformId: number, kind: 'interval' | 'cumulative', user: AuthenticatedUser) {
    const p = await this.parseAdRows(file, platformId);
    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const dup = await this.uploads.findOne({ where: { fileHash, periodStart, periodEnd, fileType: 'ad', platformId, adFileKind: kind } });
    const beforeTotal = await this.effectiveAdTotal(periodStart, periodEnd, platformId);
    const afterTotal = kind === 'cumulative' ? p.rawTotal : Math.round((beforeTotal + p.rawTotal) * 100) / 100;
    return {
      periodStart,
      periodEnd,
      platformId,
      kind,
      fileName: this.utf8Name(file.originalname),
      fileHash,
      isPddReport: p.isPddReport,
      duplicate: !!dup,
      duplicateBatchId: dup?.id ?? null,
      originalFileTotal: p.rawTotal,
      recognizedTotal: p.rawTotal,
      newCount: p.rows.length,
      mapped: p.mapped,
      pending: p.pending,
      beforeTotal,
      afterTotal,
      rows: p.rows,
    };
  }

  /** 上传投流文件（确认入账；累计快照覆盖、区间明细累加；只归集到产品大类） */
  async uploadAd(file: Express.Multer.File, periodStart: string, periodEnd: string, platformId: number, kind: 'interval' | 'cumulative', user: AuthenticatedUser) {
    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const fileName = this.utf8Name(file.originalname);
    // 内容指纹去重（§3.3）：同一内容文件（含改名）重复上传直接拒绝，不生成新批次
    const dup = await this.uploads.findOne({ where: { fileHash, periodStart, periodEnd, fileType: 'ad', platformId, adFileKind: kind } });
    if (dup) {
      return { success: true, duplicate: true, existingBatchId: dup.id, existingFileName: dup.fileName, imported: 0, mapped: 0, pending: 0, totalAmount: 0, message: `该文件内容与批次 #${dup.id} 相同，未生成新批次` };
    }
    const p = await this.parseAdRows(file, platformId);
    let rows = p.rows;

    // 累计快照：覆盖该周期该平台已有的文件投流（只保留最新快照，不与旧快照相加）
    if (kind === 'cumulative') {
      await this.adCosts.delete({ periodStart, periodEnd, platformId, source: 'file' } as any);
    } else {
      // 区间明细：按记录唯一键（平台+周期+账户+商品ID/名称+金额）去重，避免重复累加
      const existing = await this.adCosts.find({ where: { periodStart, periodEnd, platformId, source: 'file', voided: 0 } });
      const existingKeys = new Set(existing.map((a) => `${a.account ?? ''}|${a.productName ?? ''}|${Number(a.amount ?? 0)}`));
      rows = rows.filter((r) => {
        const k = `${r.account}|${r.productName}|${r.amount}`;
        if (existingKeys.has(k)) return false;
        existingKeys.add(k);
        return true;
      });
    }

    let imported = 0;
    for (const r of rows) {
      await this.adCosts.save(this.adCosts.create({
        periodStart, periodEnd, platformId, productId: r.productId,
        productName: r.productName, account: r.account, amount: r.amount,
        source: 'file', status: 'confirmed',
        note: p.isPddReport ? `商品ID ${r.rawProductId}` : null,
        batchId: null,
      }));
      imported++;
    }

    const fileUrl = await this.storage.save(file.buffer, `sc-ad-${Date.now()}-${fileName}`, file.mimetype);
    const rec = await this.uploads.save(this.uploads.create({
      periodStart, periodEnd, fileName,
      fileHash, fileUrl, fileType: 'ad', platformId, adFileKind: kind,
      rowCount: imported, addedCount: imported, updatedCount: 0, unchangedCount: 0,
      uploadedBy: user.userId,
    }));
    // 回填 batchId（供批次作废/恢复追溯）
    if (imported) {
      await this.dataSource.query(
        `UPDATE short_cycle_ad_costs SET batch_id = ? WHERE period_start = ? AND period_end = ? AND platform_id = ? AND source = 'file' AND batch_id IS NULL`,
        [rec.id, periodStart, periodEnd, platformId],
      );
    }

    const totalAmount = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    return { success: true, uploadId: rec.id, imported, mapped: p.mapped, pending: p.pending, totalAmount };
  }

  private num(row: any, keys: string[]): number {
    for (const k of keys) { const v = row[k]; if (v !== null && v !== undefined && String(v).trim() !== '') { const n = Number(String(v).replace(/[,，]/g, '')); if (!isNaN(n)) return n; } }
    return 0;
  }
  private str(row: any, keys: string[]): string {
    for (const k of keys) { const v = row[k]; if (v !== null && v !== undefined && String(v).trim() !== '') return String(v).trim(); }
    return '';
  }

  /** 手工录入投流（产品大类级）；手工记录可直接编辑，文件记录只读（用修正单调整） */
  async saveAdManual(dto: {
    id?: number; periodStart: string; periodEnd: string; platformId: number;
    productId?: number | null; productName?: string; amount: number;
    exposure?: number; clicks?: number; orderAmount?: number; note?: string;
  }, user: AuthenticatedUser) {
    const data = {
      periodStart: dto.periodStart, periodEnd: dto.periodEnd, platformId: dto.platformId,
      productId: dto.productId ?? null, productName: dto.productName ?? null, amount: dto.amount,
      source: 'manual', status: 'confirmed', voided: 0, note: dto.note ?? null,
      updatedBy: user?.userId ?? null,
    };
    if (dto.id) {
      const existing = await this.adCosts.findOne({ where: { id: dto.id } });
      if (existing && existing.source === 'file') {
        throw new BadRequestException('文件导入的原始记录只读，请通过「修正单」调整金额/映射');
      }
      await this.adCosts.update(dto.id, data);
      return this.adCosts.findOne({ where: { id: dto.id } });
    }
    return this.adCosts.save(this.adCosts.create(data));
  }

  async voidAd(id: number, user?: AuthenticatedUser) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    await this.adCosts.update(id, { status: 'voided', voided: 1, updatedBy: user?.userId ?? null });
    return { success: true };
  }

  /** 映射待确认投流到标准产品大类 */
  async mapAd(id: number, productId: number | null, user?: AuthenticatedUser) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    await this.adCosts.update(id, { productId, status: 'confirmed', voided: 0, updatedBy: user?.userId ?? null });
    return this.adCosts.findOne({ where: { id } });
  }

  async recoverAd(id: number, user?: AuthenticatedUser) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    await this.adCosts.update(id, { status: 'confirmed', voided: 0, updatedBy: user?.userId ?? null });
    return { success: true };
  }

  // ---------- 物流费（文件上传 / 手工录入，平台级） ----------

  /** 手工录入物流费（平台级） */
  async saveLogisticsManual(dto: { id?: number; periodStart: string; periodEnd: string; platformId: number | null; amount: number; note?: string }, user: AuthenticatedUser) {
    if (!dto.periodStart || !dto.periodEnd) throw new BadRequestException('请指定统计周期');
    if (!dto.amount) throw new BadRequestException('请填写物流费金额');
    const data = {
      periodStart: dto.periodStart, periodEnd: dto.periodEnd,
      platformId: dto.platformId ?? null, amount: dto.amount,
      source: 'manual', status: 'confirmed', voided: 0, note: dto.note ?? null,
      updatedBy: user?.userId ?? null,
    };
    if (dto.id) {
      const existing = await this.logistics.findOne({ where: { id: dto.id } });
      if (!existing) throw new NotFoundException('物流费记录不存在');
      if (existing.source === 'file') throw new BadRequestException('文件导入的原始记录只读，请先作废再手工录入');
      await this.logistics.update(dto.id, data);
      return this.logistics.findOne({ where: { id: dto.id } });
    }
    return this.logistics.save(this.logistics.create(data));
  }

  /** 上传物流费文件：识别 平台 + 金额（物流费/快递费/运费/金额）列，按平台归集 */
  async uploadLogistics(file: Express.Multer.File, periodStart: string, periodEnd: string, user: AuthenticatedUser) {
    if (!file) throw new BadRequestException('请上传物流费文件');
    const { sheets } = await parseBill(file.buffer, file.originalname);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('文件没有有效数据');
    const platforms = await this.platforms.find();
    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const fileName = this.utf8Name(file.originalname);
    const col = (row: any, keys: string[]) => { const h = sheet.headers.find((x) => keys.some((k) => String(x).includes(k))); return h ? String(row[h] ?? '').trim() : ''; };
    const num = (row: any, keys: string[]): number => { const h = sheet.headers.find((x) => keys.some((k) => String(x).includes(k))); if (!h) return 0; const n = Number(String(row[h] ?? '').replace(/[,，]/g, '')); return isNaN(n) ? 0 : n; };

    const fileUrl = await this.storage.save(file.buffer, `sc-logistics-${Date.now()}-${fileName}`, file.mimetype);
    const batch = await this.uploads.save(this.uploads.create({
      periodStart, periodEnd, fileName, fileHash, fileUrl, fileType: 'logistics', platformId: null,
      rowCount: 0, addedCount: 0, updatedCount: 0, unchangedCount: 0, uploadedBy: user.userId,
    }));

    let imported = 0, unmapped = 0; let total = 0;
    for (const row of sheet.rows) {
      const platformRaw = col(row, ['平台名称', '所属平台', '平台']);
      const amount = num(row, ['物流费', '快递费', '运费', '物流费用', '金额']);
      if (!amount && !platformRaw) continue;
      if (/^(总计|合计|小计)/.test(platformRaw)) continue;
      const platformId = platformRaw ? matchPlatformName(platformRaw, platforms) : null;
      if (!platformId) { unmapped++; continue; }
      await this.logistics.save(this.logistics.create({ periodStart, periodEnd, platformId, amount, source: 'file', status: 'confirmed', voided: 0, note: null, batchId: batch.id }));
      imported++; total += amount;
    }
    await this.uploads.update(batch.id, { rowCount: imported, addedCount: imported });
    return { success: true, uploadId: batch.id, imported, unmapped, totalAmount: Math.round(total * 100) / 100 };
  }

  async listLogistics(periodStart?: string, periodEnd?: string) {
    const qb = this.logistics.createQueryBuilder('l').orderBy('l.id', 'DESC');
    if (periodStart) qb.andWhere('l.periodStart = :s', { s: periodStart });
    if (periodEnd) qb.andWhere('l.periodEnd = :e', { e: periodEnd });
    const list = await qb.getMany();
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    return list.map((l) => ({ ...l, platformName: l.platformId != null ? pname.get(l.platformId) ?? '' : '公共' }));
  }

  async voidLogistics(id: number) {
    const rec = await this.logistics.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('物流费记录不存在');
    await this.logistics.update(id, { voided: 1, status: 'voided' });
    return { success: true };
  }

  async recoverLogistics(id: number) {
    const rec = await this.logistics.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('物流费记录不存在');
    await this.logistics.update(id, { voided: 0, status: 'confirmed' });
    return { success: true };
  }

  async deleteLogistics(id: number) {
    const rec = await this.logistics.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('物流费记录不存在');
    if (rec.source === 'file') throw new BadRequestException('文件导入的原始记录只读，请用「作废」处理');
    await this.logistics.delete(id);
    return { success: true };
  }

  /** 短周期投流「修正单」：对文件导入的原始记录建立修正，覆盖产品归属/金额（原始记录不变） */
  async saveAdCorrection(dto: {
    adCostId: number;
    productId?: number | null;
    amount: number;
    reason?: string;
    note?: string;
  }, user?: AuthenticatedUser) {
    const rec = await this.adCosts.findOne({ where: { id: dto.adCostId } });
    if (!rec) throw new NotFoundException('原始投流记录不存在');
    const before = {
      periodStart: rec.periodStart,
      periodEnd: rec.periodEnd,
      platformId: rec.platformId,
      productId: rec.productId,
      amount: Number(rec.amount ?? 0),
    };
    const corr = this.adCorrections.create({
      adCostId: rec.id,
      periodStart: rec.periodStart,
      periodEnd: rec.periodEnd,
      platformId: rec.platformId,
      productId: dto.productId !== undefined ? dto.productId : rec.productId,
      amount: dto.amount,
      beforeJson: JSON.stringify(before),
      reason: dto.reason ?? null,
      note: dto.note ?? null,
      createdBy: user?.userId ?? null,
    });
    await this.adCorrections.save(corr);
    return this.adCorrections.findOne({ where: { id: corr.id } });
  }

  /** 短周期投流修正单列表（修正历史） */
  async listAdCorrections(periodStart?: string, periodEnd?: string) {
    const qb = this.adCorrections.createQueryBuilder('c').orderBy('c.id', 'DESC');
    if (periodStart) qb.andWhere('c.periodStart = :s', { s: periodStart });
    if (periodEnd) qb.andWhere('c.periodEnd = :e', { e: periodEnd });
    const list = await qb.getMany();
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    return list.map((c) => ({
      ...c,
      platformName: c.platformId != null ? pname.get(c.platformId) ?? '' : '',
      productName: c.productId != null ? prodName.get(c.productId) ?? '' : '',
      before: c.beforeJson ? JSON.parse(c.beforeJson) : null,
    }));
  }

  /** 撤销/纠错删除短周期投流修正单（回到原始值） */
  async deleteAdCorrection(id: number) {
    const rec = await this.adCorrections.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('修正单不存在');
    await this.adCorrections.delete(id);
    return { success: true };
  }

  /** 解析短周期投流「有效版本」：修正单覆盖 + 排除作废（汇总只统计当前有效版本） */
  private async resolveShortCycleAdCosts(periodStart: string, periodEnd: string, platformId?: number): Promise<any[]> {
    const where: any = { periodStart, periodEnd };
    if (platformId) where.platformId = platformId;
    const rows = await this.adCosts.find({ where });
    const corrections = await this.adCorrections.find({ order: { id: 'DESC' } });
    const corrByAd = new Map<number, ShortCycleAdCorrection>();
    for (const c of corrections) if (!corrByAd.has(c.adCostId)) corrByAd.set(c.adCostId, c);
    return rows
      .filter((r) => (r as any).voided !== 1 && r.status !== 'voided')
      .map((r) => {
        const c = corrByAd.get(r.id);
        if (c) return { ...r, productId: c.productId, amount: c.amount, corrected: true };
        return { ...r, corrected: false };
      });
  }

  /** 作废上传批次（软删除）：该批次订单/投流退出计算，保留上传记录可恢复 */
  async voidUpload(id: number) {
    const rec = await this.uploads.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('批次不存在');
    await this.uploads.update(id, { status: 'voided' });
    await this.dataSource.query(`UPDATE short_cycle_orders SET voided = 1 WHERE batch_id = ?`, [id]);
    await this.dataSource.query(`UPDATE short_cycle_ad_costs SET voided = 1 WHERE batch_id = ?`, [id]);
    await this.dataSource.query(`UPDATE short_cycle_logistics SET voided = 1 WHERE batch_id = ?`, [id]);
    return { success: true };
  }

  /** 恢复已作废批次 */
  async recoverUpload(id: number) {
    const rec = await this.uploads.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('批次不存在');
    await this.uploads.update(id, { status: 'success' });
    await this.dataSource.query(`UPDATE short_cycle_orders SET voided = 0 WHERE batch_id = ?`, [id]);
    await this.dataSource.query(`UPDATE short_cycle_ad_costs SET voided = 0 WHERE batch_id = ?`, [id]);
    await this.dataSource.query(`UPDATE short_cycle_logistics SET voided = 0 WHERE batch_id = ?`, [id]);
    return { success: true };
  }

  /** 重新解析原始批次：读取后台保存的原始文件，用当前解析规则重写该批次的订单/投流（不要求用户重新上传） */
  async reparseUpload(id: number, user?: AuthenticatedUser) {
    const rec = await this.uploads.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('批次不存在');
    if (!rec.fileUrl) throw new BadRequestException('该批次未保存原始文件，无法重新解析，请重新上传');
    // 读取原始文件（fileUrl 形如 /uploads/sc-jst-... ）
    const key = rec.fileUrl.replace(/^\/uploads\//, '');
    const buf = readFileSync(join(process.cwd(), 'uploads', key));
    const { sheets } = await parseBill(buf, rec.fileName);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('原始文件没有有效数据');

    if (rec.fileType === 'jst') {
      const platforms = await this.platforms.find();
      const lines = parseJstOrderLines(sheet.rows, (name) => matchPlatformName(name, platforms));
      let added = 0, updated = 0, unchanged = 0, unmapped = 0;
      // 删除该批次的旧订单（物理替换，非作废），按当前规则重写
      await this.orders.delete({ batchId: id });
      for (const l of lines) {
        const pid = l.platformId ?? null;
        const orderNo = String(l.onlineOrderNo ?? '');
        const sku = String(l.sku ?? '');
        if (!orderNo) { unmapped++; continue; }
        const key2 = this.orderKey(pid, orderNo, sku);
        const data = {
          periodStart: rec.periodStart, periodEnd: rec.periodEnd, platformId: pid,
          onlineOrderNo: this.normOrderNo(orderNo), sku: sku || null, productName: l.productName ?? null,
          quantity: Number(l.quantity ?? 0), sellerReceived: Number(l.sellerReceived ?? 0),
          buyerPaid: Number(l.buyerPaid ?? 0), productAmount: Number(l.productAmount ?? 0),
          orderRefundAmount: Number(l.orderRefundAmount ?? 0), orderTime: l.orderTime ?? null, batchId: id,
        };
        const existing = await this.orders.findOne({ where: { uniqueKey: key2 } });
        if (!existing) { await this.orders.save(this.orders.create({ ...data, uniqueKey: key2 })); added++; }
        else {
          const changed = Math.abs(existing.sellerReceived - data.sellerReceived) > 0.005
            || Math.abs(existing.orderRefundAmount - data.orderRefundAmount) > 0.005
            || existing.quantity !== data.quantity;
          if (changed) { await this.orders.update(existing.id, data); updated++; } else { unchanged++; }
        }
      }
      await this.uploads.update(id, { rowCount: lines.length, addedCount: added, updatedCount: updated, unchangedCount: unchanged });
      return { success: true, fileType: 'jst', total: lines.length, added, updated, unchanged, unmapped };
    }

    if (rec.fileType === 'ad') {
      const pid = rec.platformId ?? 0;
      const p = await this.parseAdRows({ buffer: buf, originalname: rec.fileName } as any, pid);
      // 先删除该批次旧投流记录，再按当前规则重写（物理替换，避免旧 0 金额残留造成重复）
      await this.adCosts.delete({ batchId: id } as any);
      for (const r of p.rows) {
        await this.adCosts.save(this.adCosts.create({
          periodStart: rec.periodStart, periodEnd: rec.periodEnd, platformId: pid, productId: r.productId,
          productName: r.productName, account: r.account, amount: r.amount, source: 'file', status: 'confirmed',
          note: p.isPddReport ? `商品ID ${r.rawProductId}` : null, batchId: id,
        }));
      }
      await this.uploads.update(id, { rowCount: p.rows.length, addedCount: p.rows.length, updatedCount: 0, unchangedCount: 0 });
      return { success: true, fileType: 'ad', imported: p.rows.length, mapped: p.mapped, pending: p.pending, totalAmount: Math.round(p.rows.reduce((s, r) => s + r.amount, 0) * 100) / 100 };
    }

    throw new BadRequestException('未知批次类型，无法重新解析');
  }

  /** 确认无投流（平台级 productId=null 或产品级）；检测冲突 */
  async confirmNoAd(dto: { periodStart: string; periodEnd: string; platformId: number; productId?: number | null; note?: string }, user: AuthenticatedUser) {
    const { periodStart, periodEnd, platformId, productId = null } = dto;
    // 冲突检测：该平台（或产品）已有正数投流（修正后有效金额）
    const existing = await this.resolveShortCycleAdCosts(periodStart, periodEnd, platformId);
    const conflict = existing.filter((a) => Number(a.amount ?? 0) > 0 && (productId == null || a.productId === productId));
    if (conflict.length) {
      return { success: false, conflict: true, conflictAmount: Math.round(conflict.reduce((s, a) => s + Number(a.amount ?? 0), 0) * 100) / 100 };
    }
    const rec = await this.noAds.findOne({ where: { periodStart, periodEnd, platformId, productId: productId == null ? undefined : productId } as any });
    if (rec) await this.noAds.update(rec.id, { confirmedBy: user.userId, note: dto.note ?? null });
    else await this.noAds.save(this.noAds.create({ periodStart, periodEnd, platformId, productId, confirmedBy: user.userId, note: dto.note ?? null }));
    return { success: true, conflict: false };
  }

  async revokeNoAd(id: number) {
    const rec = await this.noAds.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('确认记录不存在');
    await this.noAds.delete(id);
    return { success: true };
  }

  /** 经营快报：整体指标 + 产品排名 */
  async report(periodStart: string, periodEnd: string, user: AuthenticatedUser, platformId?: number) {
    const platforms = await this.platforms.find();
    const pname = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const prodName = new Map(products.map((p) => [p.id, p.name]));
    const skus: any[] = await this.dataSource.query(`SELECT id, sku, name, product_id, conversion_factor FROM product_skus`);
    const skuBySku = new Map(skus.map((s: any) => [String(s.sku).toLowerCase(), s]));
    const aliases: any[] = await this.dataSource.query(`SELECT platform_id, platform_sku, product_id, sku_id FROM sku_aliases WHERE status = 'mapped'`);

    const resolve = (pid: number | null, raw: string): any => {
      if (!raw) return null;
      const a = aliases.find((x) => x.platform_id === pid && x.platform_sku === raw);
      if (a) return skus.find((s) => s.id === a.sku_id) ?? null;
      return skuBySku.get(raw.toLowerCase()) ?? null;
    };

    // 订单按「聚水潭下单时间」统计（短周期口径），投流/无投流按统计周期
    const orderRows: any[] = platformId
      ? await this.dataSource.query(
          `SELECT platform_id AS platformId, sku, product_name AS productName, online_order_no AS onlineOrderNo,
                  quantity, seller_received AS sellerReceived, order_refund_amount AS orderRefundAmount
           FROM short_cycle_orders WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ? AND platform_id = ?`,
          [periodStart, periodEnd, platformId],
        )
      : await this.dataSource.query(
          `SELECT platform_id AS platformId, sku, product_name AS productName, online_order_no AS onlineOrderNo,
                  quantity, seller_received AS sellerReceived, order_refund_amount AS orderRefundAmount
           FROM short_cycle_orders WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?`,
          [periodStart, periodEnd],
        );
    const adRows = await this.resolveShortCycleAdCosts(periodStart, periodEnd, platformId);
    const noAdRows = await this.noAds.find({ where: { periodStart, periodEnd } });
    // 物流费（平台级，文件/手工）
    const logisticsRows = await this.logistics.find({ where: { periodStart, periodEnd, voided: 0 } });
    const platformLogistics = new Map<number, number>();
    let totalLogistics = 0;
    for (const l of logisticsRows) {
      totalLogistics += Number(l.amount ?? 0);
      if (l.platformId != null) platformLogistics.set(l.platformId, (platformLogistics.get(l.platformId) ?? 0) + Number(l.amount ?? 0));
    }
    const platformNoAd = new Set(noAdRows.filter((n) => n.productId == null).map((n) => n.platformId));
    const productNoAd = new Set(noAdRows.filter((n) => n.productId != null).map((n) => `${n.platformId}_${n.productId}`));

    // 按 (平台 + 产品) 聚合订单
    const agg = new Map<string, any>();
    // 按 (产品 + 规格SKU) 聚合订单（同 SKU 跨平台合并）
    const skuAgg = new Map<string, any>();
    let totalSeller = 0; let totalRefund = 0; let totalQty = 0; let totalOrders = 0;
    const orderNoSet = new Set<string>();
    for (const r of orderRows) {
      const pid = r.platformId;
      const sku = resolve(pid, r.sku ?? '');
      const productId = sku?.product_id ?? null;
      const key = `${pid}_${productId ?? 'unmapped'}`;
      const a = agg.get(key) ?? { platformId: pid, productId, quantity: 0, seller: 0, refund: 0, orders: new Set() };
      a.quantity += r.quantity;
      a.seller += Number(r.sellerReceived ?? 0);
      a.refund += Number(r.orderRefundAmount ?? 0);
      a.orders.add(r.onlineOrderNo);
      orderNoSet.add(`${pid}_${r.onlineOrderNo}`);
      agg.set(key, a);

      const skuId = sku?.id ?? null;
      const skey = `${productId ?? 'unmapped'}_${skuId ?? 'null'}`;
      const sk = skuAgg.get(skey) ?? {
        productId, skuId, skuCode: sku?.sku ?? '', specName: sku?.name ?? '待补充规格',
        conversionFactor: sku?.conversion_factor ?? 1,
        quantity: 0, baseQuantity: 0, seller: 0, refund: 0, orders: new Set(),
      };
      sk.quantity += r.quantity;
      sk.baseQuantity += r.quantity * (sku?.conversion_factor ?? 1);
      sk.seller += Number(r.sellerReceived ?? 0);
      sk.refund += Number(r.orderRefundAmount ?? 0);
      sk.orders.add(r.onlineOrderNo);
      skuAgg.set(skey, sk);
    }
    for (const a of agg.values()) { a.orderCount = a.orders.size; delete a.orders; }
    totalSeller = orderRows.reduce((s, r) => s + Number(r.sellerReceived ?? 0), 0);
    totalRefund = orderRows.reduce((s, r) => s + Number(r.orderRefundAmount ?? 0), 0);
    totalQty = orderRows.reduce((s, r) => s + r.quantity, 0);
    totalOrders = new Set(orderRows.map((r) => `${r.platformId}_${r.onlineOrderNo}`)).size;

    // 投流按 (平台 + 产品) 聚合
    const adMap = new Map<string, number>();
    let totalAd = 0; let pendingAd = 0;
    for (const a of adRows) {
      totalAd += Number(a.amount ?? 0);
      const key = `${a.platformId}_${a.productId ?? 'unmapped'}`;
      adMap.set(key, (adMap.get(key) ?? 0) + Number(a.amount ?? 0));
    }

    // 产品排名（标准产品大类合并所有平台）
    const productAgg = new Map<number, { quantity: number; orders: number; seller: number; refund: number; ad: number }>();
    for (const a of agg.values()) {
      if (a.productId == null) continue;
      const p = productAgg.get(a.productId) ?? { quantity: 0, orders: 0, seller: 0, refund: 0, ad: 0 };
      p.quantity += a.quantity; p.orders += a.orderCount; p.seller += a.seller; p.refund += a.refund;
      productAgg.set(a.productId, p);
    }
    for (const [key, amt] of adMap) {
      const productId = Number(key.split('_')[1]);
      if (!productId || isNaN(productId)) { pendingAd += amt; continue; }
      const p = productAgg.get(productId) ?? { quantity: 0, orders: 0, seller: 0, refund: 0, ad: 0 };
      p.ad += amt;
      productAgg.set(productId, p);
    }

    const r2 = (n: number) => Math.round(n * 100) / 100;
    // 上周期各产品净销售额（用于「较上周期变化」）
    const prevNet = await this.previousProductNet(periodStart, periodEnd);
    // 各产品在各平台的明细（用于产品展开）
    const productPlatformMap = new Map<number, any[]>();
    for (const a of agg.values()) {
      if (a.productId == null) continue;
      const list = productPlatformMap.get(a.productId) ?? [];
      list.push({
        platformId: a.platformId,
        platformName: pname.get(a.platformId) ?? '',
        quantity: a.quantity,
        orders: a.orderCount,
        seller: r2(a.seller),
        refund: r2(a.refund),
        netRevenue: r2(a.seller - a.refund),
      });
      productPlatformMap.set(a.productId, list);
    }
    // 各产品的规格/SKU 明细（同 SKU 跨平台合并）
    const productSkuMap = new Map<number, any[]>();
    for (const sk of skuAgg.values()) {
      if (sk.productId == null) continue;
      const orderCount = sk.orders.size;
      const list = productSkuMap.get(sk.productId) ?? [];
      list.push({
        skuId: sk.skuId,
        skuCode: sk.skuCode,
        specName: sk.specName,
        conversionFactor: sk.conversionFactor,
        quantity: sk.quantity,
        baseQuantity: r2(sk.baseQuantity),
        orderCount,
        seller: r2(sk.seller),
        refund: r2(sk.refund),
        netRevenue: r2(sk.seller - sk.refund),
      });
      productSkuMap.set(sk.productId, list);
    }
    const productList = Array.from(productAgg.entries()).map(([productId, p]) => {
      const net = p.seller - p.refund;
      const prevEntry = prevNet.get(productId);
      const prev = prevEntry?.net ?? null;
      const prevSource = prevEntry?.source ?? null;
      // 环比口径（净销售额）：上周期为0且本周期>0=新增；两期都0=—；上周期无数据=数据不足；否则算百分比
      let changeType: string;
      let changePct: number | null = null;
      if (prev == null) changeType = 'insufficient';
      else if (Math.abs(prev) < 0.005 && net > 0) changeType = 'new';
      else if (Math.abs(prev) < 0.005 && Math.abs(net) < 0.005) changeType = 'zero';
      else {
        changeType = 'pct';
        changePct = Math.round(((net - prev) / prev) * 1000) / 10;
      }
      const platDetails = (productPlatformMap.get(productId) ?? []).map((pd) => ({
        ...pd,
        adCost: r2(adMap.get(`${pd.platformId}_${productId}`) ?? 0),
      }));
      return {
        productId,
        name: prodName.get(productId) ?? `#${productId}`,
        quantity: p.quantity,
        orders: p.orders,
        seller: r2(p.seller),
        refund: r2(p.refund),
        netRevenue: r2(net),
        adCost: r2(p.ad),
        roas: p.ad > 0 ? (net / p.ad) : null,
        adPerOrder: p.orders > 0 ? r2(p.ad / p.orders) : 0,
        changeType,
        changePct,
        prevSource,
        prevNet: prev != null ? r2(prev) : null,
        platforms: platDetails,
        skus: (productSkuMap.get(productId) ?? []).sort((a, b) => b.quantity - a.quantity),
      };
    }).sort((a, b) => b.netRevenue - a.netRevenue);

    // 产品合计守恒校验：产品各项合计应等于平台/整体合计
    const prodSum = {
      quantity: productList.reduce((s, p) => s + p.quantity, 0),
      orders: productList.reduce((s, p) => s + p.orders, 0),
      seller: r2(productList.reduce((s, p) => s + p.seller, 0)),
      refund: r2(productList.reduce((s, p) => s + p.refund, 0)),
    };
    const conservation = {
      quantityDiff: Math.round((totalQty - prodSum.quantity) * 100) / 100,
      ordersDiff: totalOrders - prodSum.orders,
      sellerDiff: Math.round((totalSeller - prodSum.seller) * 100) / 100,
      refundDiff: Math.round((totalRefund - prodSum.refund) * 100) / 100,
      // 订单数不参与硬校验（同一订单可含多个产品，产品订单合计会大于平台订单数）
      passed: Math.abs(totalQty - prodSum.quantity) < 0.01 && Math.abs(totalSeller - prodSum.seller) < 0.01 && Math.abs(totalRefund - prodSum.refund) < 0.01,
    };

    const netRevenue = totalSeller - totalRefund;

    // 异常提醒（固定规则，第一版）
    const fmt = (n: number) => n.toFixed(2);
    const anomalies: Array<{ type: string; level: 'warning' | 'danger'; message: string; platformId?: number | null }> = [];
    for (const p of productList) {
      if (p.adCost > 0 && p.quantity === 0) {
        anomalies.push({ type: 'ad_no_sales', level: 'danger', message: `「${p.name}」有投流 ${fmt(p.adCost)} 元但销量为 0` });
      }
      if (p.adCost > 0 && p.roas != null && p.roas < 1) {
        anomalies.push({ type: 'low_roas', level: 'warning', message: `「${p.name}」ROAS ${p.roas.toFixed(2)} 过低` });
      }
    }
    // 有销售但投流未确认的平台
    for (const p of platforms) {
      const hasSales = agg.has(`${p.id}_unmapped`) || Array.from(agg.keys()).some((k) => k.startsWith(`${p.id}_`));
      const adStatus = platformNoAd.has(p.id) ? 'no_ad' : (adRows.some((a) => a.platformId === p.id) ? 'has_ad' : 'unconfirmed');
      if (hasSales && adStatus === 'unconfirmed') {
        anomalies.push({ type: 'ad_unconfirmed', level: 'warning', message: `「${p.name}」有销售但投流未确认` });
      }
    }
    // 订单数与金额矛盾：有订单但销售额/退款均为 0（如抖音聚水潭订单缺失金额字段），提示追溯源行
    for (const a of agg.values()) {
      if (a.orderCount > 0 && Math.abs(a.seller) < 0.005 && Math.abs(a.refund) < 0.005) {
        anomalies.push({ type: 'orders_no_amount', level: 'danger', platformId: a.platformId, message: `「${pname.get(a.platformId) ?? ''}」有 ${a.orderCount} 个订单但销售额/退款均为 0，请追溯源行确认金额` });
      }
    }
    if (pendingAd > 0.005) {
      anomalies.push({ type: 'pending_ad', level: 'warning', message: `有 ${fmt(pendingAd)} 元投流待映射到产品` });
    }
    // 数据过期：最近一次上传超过 7 天
    const lastUpload = await this.uploads.findOne({ where: { periodStart, periodEnd }, order: { id: 'DESC' } });
    if (lastUpload && (Date.now() - new Date(lastUpload.createdAt).getTime()) > 7 * 86400000) {
      anomalies.push({ type: 'stale', level: 'warning', message: '数据已超过 7 天未更新' });
    }

    // 环比对比异常：对比上一个同长度完整周期
    const prev = await this.previousTotals(periodStart, periodEnd);
    if (prev) {
      if (prev.quantity > 0 && totalQty < prev.quantity * 0.7) {
        anomalies.push({ type: 'qty_drop', level: 'danger', message: `销量较上周期下降 ${Math.round((1 - totalQty / prev.quantity) * 100)}%（${prev.quantity} → ${totalQty}）` });
      }
      if (prev.adCost > 0 && totalAd > prev.adCost * 1.3 && netRevenue <= prev.netRevenue) {
        anomalies.push({ type: 'ad_up_sales_flat', level: 'warning', message: `投流较上周期上涨 ${Math.round((totalAd / prev.adCost - 1) * 100)}% 但销售额未增长` });
      }
      if (prev.netRevenue > 0 && totalRefund > 0 && (totalRefund / totalSeller) > (prev.refund / prev.netRevenue) * 1.5) {
        anomalies.push({ type: 'refund_up', level: 'warning', message: '退款率明显高于上周期' });
      }
    }

    // 上周期区间（当前周期之前、长度完全相同且连续），供前端「较上周期变化」明确比较口径
    const days = Math.round((new Date(periodEnd).getTime() - new Date(periodStart).getTime()) / 86400000) + 1;
    const prevPeriodEnd = this.addDays(periodStart, -1);
    const prevPeriodStart = this.addDays(prevPeriodEnd, -(days - 1));

    return {
      periodStart,
      periodEnd,
      prevPeriodStart,
      prevPeriodEnd,
      total: {
        seller: r2(totalSeller),
        refund: r2(totalRefund),
        netRevenue: r2(netRevenue),
        quantity: totalQty,
        orders: totalOrders,
        refundRate: totalSeller > 0 ? r2(totalRefund / totalSeller) : 0,
        adCost: r2(totalAd),
        roas: totalAd > 0 ? (netRevenue / totalAd) : null,
        adPerOrder: totalOrders > 0 ? r2(totalAd / totalOrders) : 0,
        logisticsCost: r2(totalLogistics),
      },
      pendingAd: r2(pendingAd),
      unmappedProducts: agg.has('null_unmapped') || Array.from(agg.keys()).some((k) => k.endsWith('_unmapped')),
      conservation,
      products: productList,
      platforms: platforms.map((p) => {
        let pQty = 0, pSeller = 0, pRefund = 0, pOrders = 0, pAd = 0;
        for (const a of agg.values()) {
          if (a.platformId !== p.id) continue;
          pQty += a.quantity; pSeller += a.seller; pRefund += a.refund; pOrders += a.orderCount;
        }
        for (const [key, amt] of adMap) {
          const [pid, productId] = key.split('_');
          if (Number(pid) !== p.id) continue;
          pAd += amt;
        }
        const pNet = pSeller - pRefund;
        return {
          platformId: p.id,
          name: p.name,
          adStatus: platformNoAd.has(p.id) ? 'no_ad' : (adRows.some((a) => a.platformId === p.id) ? 'has_ad' : 'unconfirmed'),
          seller: r2(pSeller),
          refund: r2(pRefund),
          netRevenue: r2(pNet),
          quantity: pQty,
          orders: pOrders,
          adCost: r2(pAd),
          logisticsCost: r2(platformLogistics.get(p.id) ?? 0),
          roas: pAd > 0 ? r2(pNet / pAd) : null,
        };
      }),
      anomalies,
    };
  }

  /** 上一个同长度完整周期的各产品净销售额 Map（用于「较上周期变化」列） */
  private async previousProductNet(periodStart: string, periodEnd: string): Promise<Map<number, { net: number; source: 'short_cycle' | 'monthly' }>> {
    const days = Math.round((new Date(periodEnd).getTime() - new Date(periodStart).getTime()) / 86400000) + 1;
    const prevEnd = this.addDays(periodStart, -1);
    const prevStart = this.addDays(prevEnd, -(days - 1));
    const skus: any[] = await this.dataSource.query(`SELECT id, sku, product_id FROM product_skus`);
    const skuBySku = new Map(skus.map((s: any) => [String(s.sku).toLowerCase(), s]));
    const aliases: any[] = await this.dataSource.query(`SELECT platform_id, platform_sku, product_id, sku_id FROM sku_aliases WHERE status = 'mapped'`);
    const resolve = (pid: number | null, raw: string): number | null => {
      if (!raw) return null;
      const a = aliases.find((x) => x.platform_id === pid && x.platform_sku === raw);
      if (a) return a.product_id;
      return skuBySku.get(raw.toLowerCase())?.product_id ?? null;
    };
    const map = new Map<number, { net: number; source: 'short_cycle' | 'monthly' }>();
    // 1) 短周期上期订单
    const rows: any[] = await this.dataSource.query(
      `SELECT platform_id, sku, seller_received, order_refund_amount FROM short_cycle_orders
       WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?`,
      [prevStart, prevEnd],
    );
    for (const r of rows) {
      const pid = resolve(r.platform_id, r.sku);
      if (pid == null) continue;
      const cur = map.get(pid) ?? { net: 0, source: 'short_cycle' as const };
      cur.net += Number(r.seller_received ?? 0) - Number(r.order_refund_amount ?? 0);
      map.set(pid, cur);
    }
    // 短周期与月度账隔离：上周期只用短周期自己的订单，不回退月度数据；
    // 上周期没有短周期数据的产品，前端显示「上周期数据不足」。
    return map;
  }

  /** 上一个同长度完整周期的整体指标（用于环比异常） */
  private async previousTotals(periodStart: string, periodEnd: string): Promise<{ quantity: number; seller: number; refund: number; netRevenue: number; adCost: number } | null> {
    const days = Math.round((new Date(periodEnd).getTime() - new Date(periodStart).getTime()) / 86400000) + 1;
    const prevEnd = this.addDays(periodStart, -1);
    const prevStart = this.addDays(prevEnd, -(days - 1));
    const orderRows: any[] = await this.dataSource.query(
      `SELECT COALESCE(SUM(quantity),0) q, COALESCE(SUM(seller_received),0) s, COALESCE(SUM(order_refund_amount),0) r
       FROM short_cycle_orders WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?`,
      [prevStart, prevEnd],
    );
    if (!orderRows.length) return null;
    const q = Number(orderRows[0]?.q ?? 0);
    const s = Number(orderRows[0]?.s ?? 0);
    const r = Number(orderRows[0]?.r ?? 0);
    const adRows: any[] = await this.dataSource.query(
      `SELECT COALESCE(SUM(amount),0) a FROM short_cycle_ad_costs WHERE status='confirmed' AND period_start >= ? AND period_end <= ?`,
      [prevStart, prevEnd],
    );
    const ad = Number(adRows[0]?.a ?? 0);
    if (q === 0 && s === 0 && ad === 0) return null;
    return { quantity: q, seller: s, refund: r, netRevenue: s - r, adCost: ad };
  }

  /** 产品周期趋势（最近 N 个完整周）：销量/净销售额/投流/ROAS */
  async trend(productId: number, end: string, periods = 6, user: AuthenticatedUser) {
    const skus: any[] = await this.dataSource.query(`SELECT id, sku, product_id FROM product_skus`);
    const skuBySku = new Map(skus.map((s: any) => [String(s.sku).toLowerCase(), s]));
    const aliases: any[] = await this.dataSource.query(`SELECT platform_id, platform_sku, product_id, sku_id FROM sku_aliases WHERE status = 'mapped'`);
    const resolve = (pid: number | null, raw: string): number | null => {
      if (!raw) return null;
      const a = aliases.find((x) => x.platform_id === pid && x.platform_sku === raw);
      if (a) return a.product_id;
      return skuBySku.get(raw.toLowerCase())?.product_id ?? null;
    };

    const result: any[] = [];
    for (let i = periods - 1; i >= 0; i--) {
      const weekEnd = this.addDays(end, -i * 7);
      const weekStart = this.addDays(weekEnd, -6);
      const orderRows: any[] = await this.dataSource.query(
        `SELECT platform_id, sku, quantity, seller_received, order_refund_amount
         FROM short_cycle_orders WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?`,
        [weekStart, weekEnd],
      );
      let qty = 0; let seller = 0; let refund = 0;
      for (const r of orderRows) {
        if (resolve(r.platform_id, r.sku) !== productId) continue;
        qty += Number(r.quantity ?? 0);
        seller += Number(r.seller_received ?? 0);
        refund += Number(r.order_refund_amount ?? 0);
      }
      const adRows: any[] = await this.dataSource.query(
        `SELECT COALESCE(SUM(amount),0) a FROM short_cycle_ad_costs
         WHERE product_id = ? AND status='confirmed' AND period_start >= ? AND period_end <= ?`,
        [productId, weekStart, weekEnd],
      );
      const ad = Number(adRows[0]?.a ?? 0);
      const net = seller - refund;
      const hasData = qty > 0 || seller > 0 || ad > 0;
      result.push({
        start: weekStart,
        end: weekEnd,
        quantity: qty,
        netRevenue: Math.round(net * 100) / 100,
        adCost: Math.round(ad * 100) / 100,
        roas: ad > 0 ? Math.round((net / ad) * 100) / 100 : null,
        hasData,
      });
    }
    return { productId, points: result };
  }

  private addDays(date: string, delta: number): string {
    const d = new Date(date + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  /** 数据完整状态 */
  async status(periodStart: string, periodEnd: string, user: AuthenticatedUser) {
    const platforms = await this.platforms.find();
    const orderRows: any[] = await this.dataSource.query(
      `SELECT COUNT(*) AS c FROM short_cycle_orders WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?`,
      [periodStart, periodEnd],
    );
    const orderCount = Number(orderRows[0]?.c ?? 0);
    const noAdRows = await this.noAds.find({ where: { periodStart, periodEnd } });
    const adRows = await this.resolveShortCycleAdCosts(periodStart, periodEnd);
    const pendingAd = adRows.filter((a) => a.productId == null).reduce((s, a) => s + Number(a.amount ?? 0), 0);
    const platformStatus = platforms.map((p) => {
      const noAd = noAdRows.some((n) => n.platformId === p.id && n.productId == null);
      const hasAd = adRows.some((a) => a.platformId === p.id && a.productId != null);
      const hasPending = adRows.some((a) => a.platformId === p.id && a.productId == null);
      return { platformId: p.id, name: p.name, status: noAd ? 'no_ad' : hasAd || hasPending ? 'has_ad' : 'pending' };
    });
    const missing = platforms.filter((p) => !platformStatus.some((s) => s.platformId === p.id && s.status !== 'pending')).map((p) => p.name);
    return {
      orderUploaded: orderCount > 0,
      platformStatus,
      pendingAd: Math.round(pendingAd * 100) / 100,
      missing,
      complete: orderCount > 0 && missing.length === 0 && pendingAd < 0.01,
    };
  }

  /** 上传及修正记录 */
  async listUploads(periodStart?: string, periodEnd?: string) {
    const qb = this.uploads.createQueryBuilder('u').orderBy('u.id', 'DESC');
    if (periodStart) qb.andWhere('u.period_start = :s', { s: periodStart });
    if (periodEnd) qb.andWhere('u.period_end = :e', { e: periodEnd });
    const list = await qb.getMany();
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    // 数据起止日期：该批次订单的实际下单时间范围（供追溯「哪个批次覆盖了当前周期」）
    const ranges = await this.dataSource.query(
      `SELECT batch_id, MIN(substr(order_time,1,10)) mn, MAX(substr(order_time,1,10)) mx
       FROM short_cycle_orders GROUP BY batch_id`,
    );
    const rangeMap = new Map<number, { min: string; max: string }>(ranges.map((r: any) => [Number(r.batch_id), { min: r.mn, max: r.mx }]));
    return list.map((u) => {
      const rg = rangeMap.get(u.id);
      return {
        ...u,
        platformName: u.platformId != null ? pname.get(u.platformId) ?? '' : '全部平台',
        dataMinDate: rg?.min ?? null,
        dataMaxDate: rg?.max ?? null,
      };
    });
  }

  /** 无投流确认列表 */
  async listNoAds(periodStart: string, periodEnd: string) {
    const list = await this.noAds.find({ where: { periodStart, periodEnd } });
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    return list.map((n) => ({ ...n, platformName: pname.get(n.platformId) ?? '', productName: n.productId != null ? prodName.get(n.productId) ?? '' : '整平台' }));
  }

  /** 投流列表（当前周期 + 平台），含修正单信息，供核验/修正界面使用 */
  async listAdCosts(periodStart: string, periodEnd: string, platformId?: number) {
    const qb = this.adCosts.createQueryBuilder('a').orderBy('a.id', 'DESC');
    if (periodStart) qb.andWhere('a.period_start = :s', { s: periodStart });
    if (periodEnd) qb.andWhere('a.period_end = :e', { e: periodEnd });
    if (platformId) qb.andWhere('a.platform_id = :p', { p: platformId });
    const list = await qb.getMany();
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    // 每条记录的最新修正单
    const corrections = await this.adCorrections.find({ order: { id: 'DESC' } });
    const corrByAd = new Map<number, ShortCycleAdCorrection>();
    for (const c of corrections) if (!corrByAd.has(c.adCostId)) corrByAd.set(c.adCostId, c);
    return list.map((a) => {
      const c = corrByAd.get(a.id);
      return {
        ...a,
        platformName: pname.get(a.platformId) ?? '',
        productResolved: a.productId != null ? prodName.get(a.productId) ?? '' : '',
        correction: c ?? null,
        effectiveAmount: c ? Number(c.amount ?? 0) : Number(a.amount ?? 0),
        effectiveProductId: c ? c.productId : a.productId,
      };
    });
  }

  /** 短周期订单明细（按订单时间归属周期，与快报同口径，供「本周期数据明细/修正」） */
  async listOrders(periodStart: string, periodEnd: string, platformId?: number, productId?: number) {
    const list: any[] = await this.dataSource.query(
      `SELECT id, platform_id AS platformId, online_order_no AS onlineOrderNo, sku, product_name AS productName,
              quantity, seller_received AS sellerReceived, buyer_paid AS buyerPaid, order_refund_amount AS orderRefundAmount,
              order_time AS orderTime, batch_id AS batchId, voided
       FROM short_cycle_orders WHERE substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?${platformId ? ' AND platform_id = ?' : ''} ORDER BY id DESC`,
      platformId ? [periodStart, periodEnd, platformId] : [periodStart, periodEnd],
    );
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    const skus: any[] = await this.dataSource.query(`SELECT id, sku, product_id FROM product_skus`);
    const skuBySku = new Map(skus.map((s: any) => [String(s.sku).toLowerCase(), s]));
    const aliases: any[] = await this.dataSource.query(`SELECT platform_id, platform_sku, product_id FROM sku_aliases WHERE status = 'mapped'`);
    // 单笔关联：把每行订单的款号解析到标准产品
    const resolve = (pid: number | null, rawSku: string | null): number | null => {
      if (!rawSku) return null;
      const a = aliases.find((x) => x.platform_id === pid && x.platform_sku === rawSku);
      if (a?.product_id) return a.product_id;
      const s = skuBySku.get(String(rawSku).toLowerCase());
      if (s) return s.product_id;
      return null;
    };
    const mapped = list.map((o) => {
      const productId = resolve(o.platformId, o.sku);
      return {
        ...o,
        platformName: o.platformId != null ? pname.get(o.platformId) ?? '' : '',
        productId,
        stdProductName: productId != null ? prodName.get(productId) ?? '' : '',
      };
    });
    // 按产品过滤（用于「产品 → 平台 → 订单」下钻）
    if (productId !== undefined && productId !== null) return mapped.filter((o) => o.productId === productId);
    return mapped;
  }

  /** 产品规格/SKU 销量分析：平台 → 产品大类 → 规格 → SKU，只读短周期订单，与月度隔离 */
  async skuAnalysis(periodStart: string, periodEnd: string, platformId?: number, productId?: number, onlyUnmapped?: boolean) {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const rows: any[] = await this.dataSource.query(
      `SELECT platform_id AS platformId, sku, product_name AS productName, quantity,
              seller_received AS sellerReceived, order_refund_amount AS orderRefundAmount,
              online_order_no AS onlineOrderNo
       FROM short_cycle_orders
       WHERE voided = 0 AND substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?${platformId ? ' AND platform_id = ?' : ''}`,
      platformId ? [periodStart, periodEnd, platformId] : [periodStart, periodEnd],
    );

    const skus = await this.productSkus.find();
    const bySku = new Map(skus.map((s) => [s.sku.toLowerCase(), s]));
    const bySkuId = new Map(skus.map((s) => [s.id, s]));
    const aliases = await this.skuAliases.find({ where: { status: 'mapped' } });
    const byAlias = new Map(aliases.map((a) => [`${a.platformId ?? ''}_${a.platformSku}`, a.skuId]));
    const byNameProduct = new Map(aliases.filter((a) => a.platformProductName).map((a) => [`${a.platformId ?? ''}_${a.platformProductName}`, a.productId]));
    const prodNameMap = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    const platNameMap = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));

    const cells = new Map<string, any>();
    for (const o of rows) {
      const pid = o.platformId != null ? Number(o.platformId) : null;
      const rawSku = String(o.sku ?? '');
      const pname = String(o.productName ?? '');
      let spec = rawSku ? (byAlias.get(`${pid}_${rawSku}`) != null ? bySkuId.get(byAlias.get(`${pid}_${rawSku}`)!) : undefined) : undefined;
      if (!spec && rawSku) spec = bySku.get(rawSku.toLowerCase());
      const resolvedProductId = spec?.productId ?? (pname ? byNameProduct.get(`${pid}_${pname}`) ?? null : null);
      const skuId = spec?.id ?? null;

      const key = `${pid ?? 'null'}_${resolvedProductId ?? 'null'}_${skuId ?? 'null'}`;
      if (!cells.has(key)) {
        cells.set(key, { platformId: pid, productId: resolvedProductId, skuId, quantity: 0, baseQuantity: 0, orderNos: new Set<string>(), salesAmount: 0, refundOrderNos: new Set<string>() });
      }
      const c = cells.get(key);
      const qty = Number(o.quantity ?? 0);
      c.quantity += qty;
      c.baseQuantity += qty * (spec?.conversionFactor ?? 1);
      if (o.onlineOrderNo) c.orderNos.add(o.onlineOrderNo);
      c.salesAmount += Number(o.sellerReceived ?? 0);
      if (Number(o.orderRefundAmount ?? 0) > 0 && o.onlineOrderNo) c.refundOrderNos.add(o.onlineOrderNo);
    }

    let result = Array.from(cells.values()).map((c) => {
      const spec = c.skuId != null ? bySkuId.get(c.skuId) : undefined;
      const orderCount = c.orderNos.size;
      const refundOrderCount = c.refundOrderNos.size;
      return {
        platformId: c.platformId,
        platformName: c.platformId != null ? platNameMap.get(c.platformId) ?? '' : '',
        productId: c.productId,
        productName: c.productId != null ? prodNameMap.get(c.productId) ?? '' : '待确认/未映射',
        skuId: c.skuId,
        skuCode: spec?.sku ?? '',
        specName: spec?.name ?? '待补充规格',
        conversionFactor: spec?.conversionFactor ?? 1,
        quantity: c.quantity,
        baseQuantity: r2(c.baseQuantity),
        orderCount,
        salesAmount: r2(c.salesAmount),
        refundOrderCount,
        refundRate: orderCount > 0 ? r2(refundOrderCount / orderCount) : 0,
        mapped: c.skuId != null,
      };
    });
    if (productId != null) result = result.filter((r) => r.productId === productId);
    if (onlyUnmapped) result = result.filter((r) => !r.mapped);

    result.sort((a, b) => b.salesAmount - a.salesAmount);
    const summary = {
      quantity: result.reduce((s, r) => s + r.quantity, 0),
      baseQuantity: r2(result.reduce((s, r) => s + r.baseQuantity, 0)),
      orderCount: result.reduce((s, r) => s + r.orderCount, 0),
      salesAmount: r2(result.reduce((s, r) => s + r.salesAmount, 0)),
      refundOrderCount: result.reduce((s, r) => s + r.refundOrderCount, 0),
    };
    return { periodStart, periodEnd, summary, rows: result };
  }

  /** 短周期订单手工修正（文件导入原始行只读，通过修正改平台/数量/金额；保持与月度账隔离） */
  async editOrder(id: number, dto: { platformId?: number | null; quantity?: number; sellerReceived?: number; orderRefundAmount?: number; note?: string }, user?: AuthenticatedUser) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单不存在');
    const data: any = {};
    if (dto.platformId !== undefined) data.platformId = dto.platformId;
    if (dto.quantity !== undefined) data.quantity = dto.quantity;
    if (dto.sellerReceived !== undefined) data.sellerReceived = dto.sellerReceived;
    if (dto.orderRefundAmount !== undefined) data.orderRefundAmount = dto.orderRefundAmount;
    // 平台归属变化时重算唯一键（防止后续同内容上传因旧键产生重复）
    const nextPlatformId = dto.platformId !== undefined ? dto.platformId : rec.platformId;
    data.uniqueKey = this.orderKey(nextPlatformId, rec.onlineOrderNo ?? '', rec.sku ?? '');
    await this.orders.update(id, data);
    return this.orders.findOne({ where: { id } });
  }

  /** 短周期订单作废（软删除，不参与快报） */
  async voidOrder(id: number, user?: AuthenticatedUser) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单不存在');
    await this.orders.update(id, { voided: 1 });
    return { success: true };
  }

  /** 短周期订单恢复 */
  async recoverOrder(id: number, user?: AuthenticatedUser) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单不存在');
    await this.orders.update(id, { voided: 0 });
    return { success: true };
  }

  /** 一键清理指定日期范围的短周期数据（物理删除，订单/投流/物流费/上传批次一并清空）；只影响短周期，不写回月度账 */
  async clearData(start: string, end: string, user?: AuthenticatedUser) {
    if (!start || !end) throw new BadRequestException('请指定日期范围');
    const orderRes: any = await this.dataSource.query(
      `DELETE FROM short_cycle_orders WHERE substr(order_time,1,10) >= ? AND substr(order_time,1,10) <= ?`,
      [start, end],
    );
    const adRes: any = await this.dataSource.query(
      `DELETE FROM short_cycle_ad_costs WHERE period_start >= ? AND period_end <= ?`,
      [start, end],
    );
    const logisticsRes: any = await this.dataSource.query(
      `DELETE FROM short_cycle_logistics WHERE period_start >= ? AND period_end <= ?`,
      [start, end],
    );
    // 同时删除上传批次记录：否则同一文件重新上传会被内容指纹判为「重复」而拦截
    const uploadRes: any = await this.dataSource.query(
      `DELETE FROM short_cycle_uploads WHERE period_start >= ? AND period_end <= ?`,
      [start, end],
    );
    // sql.js 的 query 返回 { changes } 而非 { affectedRows }
    return {
      success: true,
      ordersCleared: Number(orderRes?.changes ?? orderRes?.affectedRows ?? 0),
      adCleared: Number(adRes?.changes ?? adRes?.affectedRows ?? 0),
      logisticsCleared: Number(logisticsRes?.changes ?? logisticsRes?.affectedRows ?? 0),
      uploadsCleared: Number(uploadRes?.changes ?? uploadRes?.affectedRows ?? 0),
    };
  }

  /** 删除纯人工新增的投流记录（物理删除）；文件导入记录只读，不允许物理删除 */
  async deleteAd(id: number, user?: AuthenticatedUser) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    if (rec.source !== 'manual') throw new BadRequestException('文件导入的原始记录不可物理删除，请使用「作废」');
    await this.adCosts.delete(id);
    return { success: true };
  }
}

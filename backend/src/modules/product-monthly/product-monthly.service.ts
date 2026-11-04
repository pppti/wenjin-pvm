import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ProductMonthlyOrderBatch } from '../../database/entities/product-monthly.entity';
import { ProductMonthlyOrder } from '../../database/entities/product-monthly.entity';
import { ProductMonthlyAdBatch } from '../../database/entities/product-monthly.entity';
import { ProductMonthlyAdCost } from '../../database/entities/product-monthly.entity';
import { ProductMonthlyMapping } from '../../database/entities/product-monthly.entity';
import { Platform } from '../../database/entities/platform.entity';
import { Product } from '../../database/entities/product.entity';
import { ProductSku } from '../../database/entities/product-sku.entity';
import { SkuAlias } from '../../database/entities/sku-alias.entity';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { parseBill } from '../uploads/bill-parser.util';
import { buildJstUniqueKey, parseJstOrderLines } from '../uploads/standard-parser.util';
import { matchPlatformName } from '../uploads/field-mapping.util';
import { normalizeProductName, extractCategory } from '../simulation/sku-suggestion.util';

/**
 * 产品月度经营测算（独立数据域）：只使用用户为本模块上传的两类月度文件
 * （当月聚水潭订单 + 当月各平台投流报表），与总看板/平台/销售对账/短周期完全隔离。
 * 结果层级：月份 → 平台 → 标准产品 → 聚水潭订单明细。
 */
@Injectable()
export class ProductMonthlyService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ProductMonthlyOrderBatch) private readonly orderBatches: Repository<ProductMonthlyOrderBatch>,
    @InjectRepository(ProductMonthlyOrder) private readonly orders: Repository<ProductMonthlyOrder>,
    @InjectRepository(ProductMonthlyAdBatch) private readonly adBatches: Repository<ProductMonthlyAdBatch>,
    @InjectRepository(ProductMonthlyAdCost) private readonly adCosts: Repository<ProductMonthlyAdCost>,
    @InjectRepository(ProductMonthlyMapping) private readonly mappings: Repository<ProductMonthlyMapping>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductSku) private readonly productSkus: Repository<ProductSku>,
    @InjectRepository(SkuAlias) private readonly skuAliases: Repository<SkuAlias>,
  ) {}

  private r2(n: number): number {
    return Math.round(n * 100) / 100;
  }

  /** 中文文件名修复（multer latin1 → utf8） */
  private utf8Name(raw: string): string {
    if (!raw) return raw;
    if (/^[\x20-\x7e]+$/.test(raw)) return raw;
    const decoded = Buffer.from(raw, 'latin1').toString('utf8');
    return decoded.includes('�') ? raw : decoded;
  }

  /** 订单唯一键：平台+内部订单号+子订单编号（缺失回退线上订单号+子订单编号+款号） */
  private orderUniqueKey(platformId: number | null, internalOrderNo: string, onlineOrderNo: string, subOrderNo: string, sku: string): string {
    const base = buildJstUniqueKey({ internalOrderNo, onlineOrderNo, subOrderNo, sku });
    return crypto.createHash('sha256').update(`${platformId ?? ''}|${base}`).digest('hex').slice(0, 32);
  }

  /** 产品解析器：本模块映射 + 全局 SKU 别名 + 直接款号 + 商品名 → 产品 */
  private async buildResolver() {
    const skus = await this.productSkus.find();
    const bySku = new Map(skus.map((s) => [s.sku.toLowerCase(), s]));
    const aliases = await this.skuAliases.find({ where: { status: 'mapped' } });
    const byAlias = new Map<string, ProductSku>();
    const byProductName = new Map<string, number>();
    const bySkuId = new Map(skus.map((s) => [s.id, s]));
    for (const a of aliases) {
      const s = a.skuId != null ? bySkuId.get(a.skuId) : undefined;
      if (s) byAlias.set(`${a.platformId ?? ''}_${a.platformSku}`, s);
      if (a.platformProductName && a.productId != null) {
        byProductName.set(`${a.platformId ?? ''}_${a.platformProductName}`, a.productId);
      }
    }
    const moduleMappings = await this.mappings.find();
    const byMapping = new Map<string, number>();
    for (const mm of moduleMappings) {
      byMapping.set(`${mm.platformId ?? ''}_${mm.rawSku ?? ''}`, mm.productId);
    }
    const products = await this.products.find();
    return { bySku, byAlias, byProductName, byMapping, products };
  }

  /** 解析 SKU → 产品 id（§五 映射顺序：模块映射 → 别名 → 直接款号 → 商品名 → null 待确认） */
  private resolveProduct(
    resolver: { byMapping: Map<string, number>; byAlias: Map<string, ProductSku>; bySku: Map<string, ProductSku>; byProductName: Map<string, number>; products: Product[] },
    pid: number | null,
    rawSku: string,
    productName: string,
  ): number | null {
    if (rawSku) {
      const m = resolver.byMapping.get(`${pid ?? ''}_${rawSku}`);
      if (m) return m;
      const a = resolver.byAlias.get(`${pid ?? ''}_${rawSku}`);
      if (a) return a.productId;
      const s = resolver.bySku.get(rawSku.toLowerCase());
      if (s) return s.productId;
    }
    if (productName) {
      const p = resolver.byProductName.get(`${pid ?? ''}_${productName}`);
      if (p) return p;
      // 名称关键词匹配：标准化后按「品类 + 关键词」匹配标准产品（品类冲突不归入）
      const norm = normalizeProductName(productName);
      const cat = extractCategory(norm);
      if (cat) {
        let best: { id: number; len: number } | null = null;
        for (const prod of resolver.products) {
          const pn = normalizeProductName(prod.name);
          if (!pn || extractCategory(pn) !== cat) continue;
          if (norm.includes(pn) || pn.includes(norm)) {
            if (!best || pn.length > best.len) best = { id: prod.id, len: pn.length };
          }
        }
        if (best) return best.id;
      }
    }
    return null;
  }

  // ---------- 订单批次上传 ----------

  async uploadOrders(file: Express.Multer.File, month: string, note: string | undefined, user: AuthenticatedUser) {
    if (!file) throw new BadRequestException('请上传聚水潭订单文件');
    if (!month) throw new BadRequestException('请填写统计月份');
    const { sheets } = await parseBill(file.buffer, file.originalname);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('文件没有有效数据');
    const platforms = await this.platforms.find();
    const lines = parseJstOrderLines(sheet.rows, (name) => matchPlatformName(name, platforms));
    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const fileName = this.utf8Name(file.originalname);

    // 内容指纹去重：同月同内容（含改名）不生成新批次
    const dup = await this.orderBatches.findOne({ where: { month, fileHash } });
    if (dup) {
      return { success: true, duplicate: true, existingBatchId: dup.id, existingFileName: dup.fileName, total: lines.length, message: `该文件内容与批次 #${dup.id} 相同，未生成新批次` };
    }

    const resolver = await this.buildResolver();
    const batch = await this.orderBatches.save(this.orderBatches.create({ month, fileName, fileHash, batchNote: note ?? null, rowCount: 0, uploadedBy: user.userId }));

    let added = 0, updated = 0, unchanged = 0, unmapped = 0;
    const platformCount: Record<string, number> = {};
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const pid = l.platformId ?? null;
      if (pid != null) platformCount[pid] = (platformCount[pid] ?? 0) + 1;
      const productId = this.resolveProduct(resolver, pid, String(l.sku ?? ''), String(l.productName ?? ''));
      if (productId == null) unmapped++;
      const key = this.orderUniqueKey(pid, String(l.internalOrderNo ?? ''), String(l.onlineOrderNo ?? ''), String(l.subOrderNo ?? ''), String(l.sku ?? ''));
      const data = {
        batchId: batch.id,
        month,
        platformId: pid,
        internalOrderNo: l.internalOrderNo ?? null,
        onlineOrderNo: l.onlineOrderNo ?? null,
        subOrderNo: l.subOrderNo ?? null,
        orderTime: l.orderTime ?? null,
        shipDate: l.shipDate ?? null,
        productName: l.productName ?? null,
        sku: l.sku ?? null,
        productId,
        quantity: Number(l.quantity ?? 0),
        sellerReceived: Number(l.sellerReceived ?? 0),
        buyerPaid: Number(l.buyerPaid ?? 0),
        refundStatus: l.refundStatus ?? null,
        refundAmount: Number(l.orderRefundAmount ?? 0),
        countSales: 1,
        sourceFile: fileName,
        sourceSheet: sheet.name ?? 'Sheet1',
        sourceRowNo: i + 1,
        voided: 0,
      };
      const existing = await this.orders.findOne({ where: { uniqueKey: key } });
      if (!existing) {
        await this.orders.save(this.orders.create({ ...data, uniqueKey: key }));
        added++;
      } else {
        const changed = existing.productId !== data.productId
          || Math.abs(existing.sellerReceived - data.sellerReceived) > 0.005
          || Math.abs(existing.buyerPaid - data.buyerPaid) > 0.005
          || Math.abs(existing.refundAmount - data.refundAmount) > 0.005
          || existing.refundStatus !== data.refundStatus
          || existing.quantity !== data.quantity;
        if (changed) {
          await this.orders.update(existing.id, data);
          updated++;
        } else {
          unchanged++;
        }
      }
    }
    await this.orderBatches.update(batch.id, { rowCount: lines.length });
    return { success: true, batchId: batch.id, total: lines.length, added, updated, unchanged, unmapped, platformCount };
  }

  // ---------- 投流批次上传 ----------

  async uploadAd(file: Express.Multer.File, month: string, platformId: number, note: string | undefined, user: AuthenticatedUser) {
    if (!file) throw new BadRequestException('请上传投流报表');
    if (!month) throw new BadRequestException('请填写统计月份');
    if (!platformId) throw new BadRequestException('投流报表必须指定平台');
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const { sheets } = await parseBill(file.buffer, file.originalname);
    const sheet = sheets[0];
    if (!sheet) throw new BadRequestException('文件没有有效数据');
    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const fileName = this.utf8Name(file.originalname);

    const dup = await this.adBatches.findOne({ where: { month, platformId, fileHash } });
    if (dup) {
      return { success: true, duplicate: true, existingBatchId: dup.id, existingFileName: dup.fileName, message: `该文件内容与批次 #${dup.id} 相同，未生成新批次` };
    }

    const resolver = await this.buildResolver();
    const batch = await this.adBatches.save(this.adBatches.create({ month, platformId, fileName, fileHash, batchNote: note ?? null, noAd: 0, uploadedBy: user.userId }));

    // 同平台同月：重复导入只保留最新批次（作废旧批次文件投流，不累计）
    const oldBatches = await this.adBatches.find({ where: { month, platformId, noAd: 0 } });
    const oldIds = oldBatches.filter((b) => b.id !== batch.id).map((b) => b.id);
    if (oldIds.length) {
      await this.dataSource.query(`UPDATE product_monthly_ad_costs SET voided = 1 WHERE batch_id IN (${oldIds.map(() => '?').join(',')})`, oldIds);
    }

    let imported = 0, pending = 0;
    let totalAmount = 0;
    let totalSalesAmount = 0;
    // 列名子串匹配：兼容「成交花费(元)」「交易额(元)」「总花费」等不同拼多多投流报表列名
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
    for (const row of sheet.rows) {
      const productName = col(row, ['商品名称', '推广商品', '产品']);
      const rawProductId = col(row, ['商品ID', '推广商品ID']);
      // 排除总计/合计/说明行（它们无商品ID，且商品名为总计或注释）
      if ((!productName || productName === '总计' || productName === '合计' || productName.startsWith('注')) && !rawProductId) continue;
      const account = col(row, ['推广账户', '推广名称', '账户', '计划名称']);
      // 投流金额：总花费优先 → 成交花费 → 花费/消耗
      const totalCost = num(row, ['总花费']);
      const dealCost = num(row, ['成交花费']);
      const amount = totalCost > 0 ? totalCost : dealCost > 0 ? dealCost : num(row, ['投流费', '花费', '消耗']);
      // 投流成交额：交易额（报表有则用报表值，无则回退聚水潭成交额）
      const tradeAmount = num(row, ['交易额', '成交额']);
      if (!amount && !productName && !rawProductId) continue;
      const productId = this.resolveProduct(resolver, platformId, rawProductId, productName);
      if (productId == null) pending++;
      totalAmount += amount;
      totalSalesAmount += tradeAmount;
      await this.adCosts.save(this.adCosts.create({
        batchId: batch.id, month, platformId,
        productId, productName: productName || rawProductId || null, account: account || null,
        amount, salesAmount: tradeAmount > 0 ? tradeAmount : null, source: 'file', status: productId != null ? 'confirmed' : 'pending', voided: 0,
        note: rawProductId ? `商品ID ${rawProductId}` : null,
      }));
      imported++;
    }
    return { success: true, batchId: batch.id, imported, pending, mapped: imported - pending, totalAmount: this.r2(totalAmount), totalSalesAmount: this.r2(totalSalesAmount) };
  }

  async confirmNoAd(month: string, platformId: number, user: AuthenticatedUser) {
    if (!user.platformIds.includes(platformId)) throw new ForbiddenException('无权操作该平台');
    const existing = await this.adBatches.findOne({ where: { month, platformId, noAd: 1 } });
    if (existing) return { success: true, id: existing.id };
    const batch = await this.adBatches.save(this.adBatches.create({ month, platformId, fileName: '确认无投流', fileHash: null, batchNote: '确认当月该平台无投流', noAd: 1, uploadedBy: user.userId }));
    return { success: true, id: batch.id };
  }

  async revokeNoAd(month: string, platformId: number) {
    await this.adBatches.delete({ month, platformId, noAd: 1 });
    return { success: true };
  }

  /** 清空某月独立域数据（订单/投流批次与明细，映射为长期规则不清除） */
  async clearMonth(month: string) {
    await this.orders.delete({ month });
    await this.orderBatches.delete({ month });
    await this.adCosts.delete({ month });
    await this.adBatches.delete({ month });
    return { success: true };
  }

  async listBatches(month: string) {
    const orderBatches = await this.orderBatches.find({ where: { month }, order: { id: 'DESC' } });
    const adBatches = await this.adBatches.find({ where: { month }, order: { id: 'DESC' } });
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    return {
      orderBatches: orderBatches.map((b) => ({ ...b, kind: 'order' })),
      adBatches: adBatches.map((b) => ({ ...b, kind: 'ad', platformName: pname.get(b.platformId) ?? '' })),
    };
  }

  // ---------- 结果计算（月份 → 平台 → 标准产品） ----------

  async results(month: string, user: AuthenticatedUser) {
    const pids = user.platformIds;
    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const products = await this.products.find();
    const prodNameMap = new Map(products.map((p) => [p.id, p.name]));

    const orders = await this.orders.find({ where: { month, voided: 0 } });
    const adCosts = await this.adCosts.find({ where: { month, voided: 0 } });
    const noAdRows = await this.adBatches.find({ where: { month, noAd: 1 } });
    const noAdPids = new Set(noAdRows.map((b) => b.platformId));

    // 按 (产品大类, SKU/规格, 平台) 聚合订单
    const resolver = await this.buildResolver();
    const skuById = new Map<number, any>();
    for (const s of resolver.bySku.values()) skuById.set(s.id, s);
    const resolveSpec = (platformId: number | null, rawSku: string | null): any => {
      if (!rawSku) return undefined;
      const a = resolver.byAlias.get(`${platformId ?? ''}_${rawSku}`);
      if (a) return a;
      return resolver.bySku.get(String(rawSku).toLowerCase());
    };
    const cellMap = new Map<string, any[]>();
    for (const o of orders) {
      const spec = resolveSpec(o.platformId, o.sku);
      const skuId = spec?.id ?? null;
      const key = `${o.productId ?? 'null'}_${skuId ?? 'null'}_${o.platformId ?? 'null'}`;
      if (!cellMap.has(key)) cellMap.set(key, []);
      cellMap.get(key)!.push(o);
    }
    const cells: any[] = [];
    for (const [key, rows] of cellMap) {
      const [pStr, skuStr, platStr] = key.split('_');
      const productId = pStr === 'null' ? null : Number(pStr);
      const skuId = skuStr === 'null' ? null : Number(skuStr);
      const platformId = platStr === 'null' ? null : Number(platStr);
      const spec = skuId != null ? skuById.get(skuId) : undefined;
      cells.push({ ...this.aggregateProduct(productId, rows, prodNameMap), productId, skuId, skuCode: spec?.sku ?? (rows[0]?.sku ?? ''), specName: spec?.name ?? '待补充规格', conversionFactor: spec?.conversionFactor ?? 1, platformId });
    }

    // 投流归到 (产品, 平台)；无产品的平台投流单独记未分配
    const platformUnassignedAd = new Map<number, number>();
    for (const a of adCosts) {
      if (a.productId == null) {
        platformUnassignedAd.set(a.platformId, (platformUnassignedAd.get(a.platformId) ?? 0) + Number(a.amount ?? 0));
        continue;
      }
      const cell = cells.find((c) => c.productId === a.productId && c.platformId === a.platformId);
      if (cell) {
        cell.adCost = this.r2((cell.adCost ?? 0) + Number(a.amount ?? 0));
        cell.adSalesFromReport = this.r2((cell.adSalesFromReport ?? 0) + Number(a.salesAmount ?? 0));
      }
    }

    // 每个 (产品, 平台) 的投流衍生指标
    for (const c of cells) {
      const hasNoAd = c.platformId != null && noAdPids.has(c.platformId);
      c.platformName = c.platformId != null ? nameMap.get(c.platformId) ?? '' : '';
      c.adSalesAmount = (c.adSalesFromReport ?? 0) > 0 ? c.adSalesFromReport : c.salesAmount; // 报表有成交额用报表值，否则回退聚水潭成交额
      c.adRate = c.salesAmount > 0 ? (c.adCost > 0 ? this.r2(c.adCost / c.salesAmount) : null) : null;
      c.roas = c.adCost > 0 ? this.r2(c.salesAmount / c.adCost) : null;
      c.adPerUnit = c.quantity > 0 ? this.r2(c.adCost / c.quantity) : null;
      c.adStatus = c.adCost > 0 ? 'has_ad' : hasNoAd ? 'no_ad' : c.orderCount > 0 ? 'unconfirmed' : 'not_applicable';
      c.adEffectNote = c.adCost > 0
        ? `该产品本月投流消耗 ${c.adCost} 元，产品整体订单销售额 ${this.r2(c.salesAmount)} 元，整体估算 ROAS 为 ${c.roas != null ? c.roas.toFixed(2) : '—'}；该指标不代表订单级广告归因。`
        : null;
      c.unassignedAd = c.platformId != null ? this.r2(platformUnassignedAd.get(c.platformId) ?? 0) : 0;
      c.noAd = hasNoAd;
    }

    // 按产品大类分组：产品 → SKU/规格 → 平台
    const productMap = new Map<string, any[]>();
    for (const c of cells) {
      const key = c.productId ?? 'null';
      if (!productMap.has(key)) productMap.set(key, []);
      productMap.get(key)!.push(c);
    }
    const productList: any[] = [];
    for (const [key, pcells] of productMap) {
      const productId = key === 'null' ? null : Number(key);
      // SKU 层：同一 SKU 跨平台合并
      const skuMap = new Map<string, any[]>();
      for (const c of pcells) {
        const skey = c.skuId ?? 'null';
        if (!skuMap.has(skey)) skuMap.set(skey, []);
        skuMap.get(skey)!.push(c);
      }
      const skus: any[] = [];
      for (const [skey, scells] of skuMap) {
        const skuId = skey === 'null' ? null : Number(skey);
        scells.sort((a, b) => b.salesAmount - a.salesAmount);
        const orderCount = scells.reduce((s, c) => s + c.orderCount, 0);
        const salesAmount = this.r2(scells.reduce((s, c) => s + c.salesAmount, 0));
        const quantity = scells.reduce((s, c) => s + c.quantity, 0);
        const refundOrderCount = scells.reduce((s, c) => s + c.refundOrderCount, 0);
        const adCost = this.r2(scells.reduce((s, c) => s + c.adCost, 0));
        skus.push({
          skuId,
          skuCode: scells[0]?.skuCode ?? '',
          specName: scells[0]?.specName ?? '待补充规格',
          conversionFactor: scells[0]?.conversionFactor ?? 1,
          orderCount,
          salesAmount,
          quantity,
          refundOrderCount,
          refundRate: orderCount > 0 ? refundOrderCount / orderCount : 0,
          adCost,
          adRate: salesAmount > 0 ? (adCost > 0 ? this.r2(adCost / salesAmount) : null) : null,
          platforms: scells,
        });
      }
      skus.sort((a, b) => b.salesAmount - a.salesAmount);
      pcells.sort((a, b) => b.salesAmount - a.salesAmount);
      const orderCount = pcells.reduce((s, c) => s + c.orderCount, 0);
      const salesAmount = this.r2(pcells.reduce((s, c) => s + c.salesAmount, 0));
      const quantity = pcells.reduce((s, c) => s + c.quantity, 0);
      const refundOrderCount = pcells.reduce((s, c) => s + c.refundOrderCount, 0);
      const adCost = this.r2(pcells.reduce((s, c) => s + c.adCost, 0));
      const unassignedAd = this.r2(pcells.reduce((s, c) => s + (c.unassignedAd ?? 0), 0));
      productList.push({
        productId,
        productName: productId != null ? prodNameMap.get(productId) ?? '' : '待确认/未映射',
        platformCount: new Set(pcells.map((c) => c.platformId ?? 'null')).size,
        orderCount,
        salesAmount,
        quantity,
        refundOrderCount,
        refundRate: orderCount > 0 ? refundOrderCount / orderCount : 0,
        adCost,
        unassignedAd,
        adRate: salesAmount > 0 ? (adCost > 0 ? this.r2(adCost / salesAmount) : null) : null,
        skus,
        platforms: pcells,
      });
    }
    productList.sort((a, b) => b.salesAmount - a.salesAmount);
    // 总投流率（模块级汇总）：全部有效投流费 ÷ 全部产品销售额
    const totalSalesAmount = this.r2(productList.reduce((s, p) => s + p.salesAmount, 0));
    const totalAdCost = this.r2(adCosts.reduce((s, a) => s + Number(a.amount ?? 0), 0));
    const totalOrderCount = productList.reduce((s, p) => s + p.orderCount, 0);
    return {
      month,
      total: {
        orderCount: totalOrderCount,
        salesAmount: totalSalesAmount,
        adCost: totalAdCost,
        adRate: totalSalesAmount > 0 ? (totalAdCost > 0 ? this.r2(totalAdCost / totalSalesAmount) : null) : null,
      },
      products: productList,
    };
  }

  private aggregateProduct(productId: number | null, rows: any[], prodNameMap: Map<number, string>) {
    const orderNos = new Set<string>();
    const refundOrderNos = new Set<string>();
    const pendingRefundOrderNos = new Set<string>();
    let salesAmount = 0;
    let quantity = 0;
    let refundAmount = 0;
    for (const o of rows) {
      const orderNo = o.onlineOrderNo || o.internalOrderNo || '';
      if (o.countSales === 1) {
        if (orderNo) orderNos.add(orderNo);
        salesAmount += Number(o.sellerReceived ?? 0);
      }
      quantity += Number(o.quantity ?? 0);
      refundAmount += Number(o.refundAmount ?? 0);
      const rs = String(o.refundStatus ?? '');
      if (orderNo && (rs === '成功退款' || rs === '部分退款成功')) refundOrderNos.add(orderNo);
      if (orderNo && rs === '等待退款') pendingRefundOrderNos.add(orderNo);
    }
    const orderCount = orderNos.size;
    const refundOrderCount = refundOrderNos.size;
    const refundRate = orderCount > 0 ? refundOrderCount / orderCount : 0;
    return {
      productId,
      productName: productId != null ? prodNameMap.get(productId) ?? '' : '待确认/未映射',
      orderCount,
      salesAmount: this.r2(salesAmount),
      quantity,
      refundOrderCount,
      refundRate,
      pendingRefundCount: pendingRefundOrderNos.size,
      refundAmount: this.r2(refundAmount),
      avgOrderValue: orderCount > 0 ? this.r2(salesAmount / orderCount) : 0,
      adCost: 0,
    };
  }

  /** 产品级月度趋势（销售额/投流/投流率），供总看板趋势图按产品筛选 */
  async trend(start: string, end: string, productId?: number) {
    const pWhere = productId != null ? ' AND product_id = ?' : '';
    const pParams = productId != null ? [productId] : [];
    const orderRows = await this.dataSource.query(
      `SELECT month, ROUND(SUM(seller_received),2) AS salesAmount,
              COUNT(DISTINCT online_order_no) AS orderCount, SUM(quantity) AS quantity
       FROM product_monthly_orders
       WHERE month BETWEEN ? AND ? AND voided = 0 AND count_sales = 1${pWhere}
       GROUP BY month`,
      [start, end, ...pParams],
    );
    const adRows = await this.dataSource.query(
      `SELECT month, ROUND(SUM(amount),2) AS adCost
       FROM product_monthly_ad_costs
       WHERE month BETWEEN ? AND ? AND voided = 0${pWhere}
       GROUP BY month`,
      [start, end, ...pParams],
    );
    const orderMap = new Map<string, any>(orderRows.map((r: any) => [r.month, r]));
    const adMap = new Map<string, any>(adRows.map((r: any) => [r.month, r]));
    const out: any[] = [];
    let m = start;
    while (m <= end) {
      const o: any = orderMap.get(m) ?? {};
      const a: any = adMap.get(m) ?? {};
      const salesAmount = Number(o.salesAmount ?? 0);
      const adCost = Number(a.adCost ?? 0);
      out.push({
        month: m,
        salesAmount: this.r2(salesAmount),
        orderCount: Number(o.orderCount ?? 0),
        quantity: Number(o.quantity ?? 0),
        adCost: this.r2(adCost),
        adRate: salesAmount > 0 ? (adCost > 0 ? this.r2(adCost / salesAmount) : null) : null,
        roas: adCost > 0 ? this.r2(salesAmount / adCost) : null,
      });
      const [y, mo] = m.split('-').map(Number);
      const d = new Date(y, mo, 1);
      m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    return out;
  }

  // ---------- 订单明细下钻 ----------

  async listOrders(month: string, platformId?: number, productId?: number, voided = 0) {
    const where: any = { month, voided };
    if (platformId) where.platformId = platformId;
    if (productId !== undefined && productId !== null) where.productId = productId;
    const list = await this.orders.find({ where, order: { id: 'DESC' } });
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    return list.map((o) => ({
      ...o,
      platformName: o.platformId != null ? pname.get(o.platformId) ?? '' : '',
      stdProductName: o.productId != null ? prodName.get(o.productId) ?? '' : '',
    }));
  }

  // ---------- 修改 / 移动 / 作废 / 恢复 ----------

  async editOrder(id: number, dto: { productId?: number | null; platformId?: number | null; countSales?: number; refundStatus?: string | null; refundAmount?: number; quantity?: number; sellerReceived?: number; buyerPaid?: number }, user?: AuthenticatedUser) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单明细不存在');
    const data: any = { updatedBy: user?.userId ?? null };
    if (dto.productId !== undefined) data.productId = dto.productId;
    if (dto.platformId !== undefined) data.platformId = dto.platformId;
    if (dto.countSales !== undefined) data.countSales = dto.countSales ? 1 : 0;
    if (dto.refundStatus !== undefined) data.refundStatus = dto.refundStatus;
    if (dto.refundAmount !== undefined) data.refundAmount = dto.refundAmount;
    if (dto.quantity !== undefined) data.quantity = dto.quantity;
    if (dto.sellerReceived !== undefined) data.sellerReceived = dto.sellerReceived;
    if (dto.buyerPaid !== undefined) data.buyerPaid = dto.buyerPaid;
    await this.orders.update(id, data);
    return this.orders.findOne({ where: { id } });
  }

  async batchOrders(dto: { ids: number[]; productId?: number | null; platformId?: number | null; countSales?: number }, user?: AuthenticatedUser) {
    if (!dto.ids?.length) throw new BadRequestException('请选择要操作的订单');
    const data: any = { updatedBy: user?.userId ?? null };
    if (dto.productId !== undefined) data.productId = dto.productId;
    if (dto.platformId !== undefined) data.platformId = dto.platformId;
    if (dto.countSales !== undefined) data.countSales = dto.countSales ? 1 : 0;
    await this.orders.update(dto.ids as any, data as any);
    return { success: true, updated: dto.ids.length };
  }

  async voidOrder(id: number, user?: AuthenticatedUser) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单明细不存在');
    await this.orders.update(id, { voided: 1, updatedBy: user?.userId ?? null });
    return { success: true };
  }

  async recoverOrder(id: number, user?: AuthenticatedUser) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单明细不存在');
    await this.orders.update(id, { voided: 0, updatedBy: user?.userId ?? null });
    return { success: true };
  }

  async deleteOrder(id: number) {
    const rec = await this.orders.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('订单明细不存在');
    await this.orders.delete(id);
    return { success: true };
  }

  // ---------- 投流：修改 / 映射 / 作废 / 恢复 ----------

  async listAdCosts(month: string, platformId?: number) {
    const where: any = { month };
    if (platformId) where.platformId = platformId;
    const list = await this.adCosts.find({ where, order: { id: 'DESC' } });
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    return list.map((a) => ({
      ...a,
      platformName: pname.get(a.platformId) ?? '',
      stdProductName: a.productId != null ? prodName.get(a.productId) ?? '' : '',
    }));
  }

  async editAdCost(id: number, dto: { productId?: number | null; amount?: number }, user?: AuthenticatedUser) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    const data: any = {};
    if (dto.productId !== undefined) data.productId = dto.productId;
    if (dto.amount !== undefined) data.amount = dto.amount;
    if (dto.productId != null) data.status = 'confirmed';
    await this.adCosts.update(id, data);
    return this.adCosts.findOne({ where: { id } });
  }

  async voidAdCost(id: number) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    await this.adCosts.update(id, { voided: 1, status: 'voided' });
    return { success: true };
  }

  async recoverAdCost(id: number) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    await this.adCosts.update(id, { voided: 0, status: 'confirmed' });
    return { success: true };
  }

  async deleteAdCost(id: number) {
    const rec = await this.adCosts.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('投流记录不存在');
    if (rec.source === 'file') throw new BadRequestException('文件导入的原始记录只读，请用「作废」处理');
    await this.adCosts.delete(id);
    return { success: true };
  }

  // ---------- 映射（SKU/商品名 → 标准产品，长期复用） ----------

  async listMappings() {
    const list = await this.mappings.find({ order: { id: 'DESC' } });
    const prodName = new Map((await this.products.find()).map((p) => [p.id, p.name]));
    const pname = new Map((await this.platforms.find()).map((p) => [p.id, p.name]));
    return list.map((m) => ({ ...m, productName: prodName.get(m.productId) ?? '', platformName: m.platformId != null ? pname.get(m.platformId) ?? '' : '' }));
  }

  async saveMapping(dto: { platformId?: number | null; rawSku?: string | null; rawProductName?: string | null; productId: number; skuId?: number | null }, user?: AuthenticatedUser) {
    if (!dto.productId) throw new BadRequestException('请选择标准产品');
    if (!dto.rawSku && !dto.rawProductName) throw new BadRequestException('请填写原始 SKU 或商品名');
    const existing = await this.mappings.findOne({ where: { platformId: dto.platformId != null ? dto.platformId : IsNull(), rawSku: dto.rawSku != null ? dto.rawSku : IsNull() } });
    const data = {
      platformId: dto.platformId ?? null,
      rawSku: dto.rawSku ?? null,
      rawProductName: dto.rawProductName ?? null,
      productId: dto.productId,
      skuId: dto.skuId ?? null,
      confirmedBy: user?.userId ?? null,
      confirmedAt: new Date(),
      ruleVersion: 1,
    };
    if (existing) {
      await this.mappings.update(existing.id, data);
      // 映射更新后：该平台该 SKU 的未映射订单立即重归产品
      await this.dataSource.query(`UPDATE product_monthly_orders SET product_id = ? WHERE platform_id = ? AND sku = ? AND product_id IS NULL`, [dto.productId, dto.platformId ?? null, dto.rawSku]);
      return this.mappings.findOne({ where: { id: existing.id } });
    }
    const rec = await this.mappings.save(this.mappings.create(data));
    await this.dataSource.query(`UPDATE product_monthly_orders SET product_id = ? WHERE platform_id = ? AND sku = ? AND product_id IS NULL`, [dto.productId, dto.platformId ?? null, dto.rawSku]);
    return rec;
  }

  async deleteMapping(id: number) {
    const rec = await this.mappings.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('映射不存在');
    await this.mappings.delete(id);
    return { success: true };
  }
}

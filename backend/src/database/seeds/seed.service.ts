import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Platform } from '../entities/platform.entity';
import { Role } from '../entities/role.entity';
import { Permission } from '../entities/permission.entity';
import { RolePermission } from '../entities/role-permission.entity';
import { User } from '../entities/user.entity';
import { ProfitConfig } from '../entities/profit-config.entity';
import { FinanceCategory } from '../entities/finance-category.entity';
import { SimulationRule } from '../entities/simulation-rule.entity';
import { Product } from '../entities/product.entity';
import { ProductSku } from '../entities/product-sku.entity';
import { StandardCategory } from '../entities/standard-category.entity';
import { CategoryMappingRule } from '../entities/category-mapping-rule.entity';
import { ROLE_CODES } from '../../common/constants/roles.constant';
import { classifyFlow } from '../../modules/uploads/flow-classifier.util';
import { normalizeProductName, extractCategory } from '../../modules/simulation/sku-suggestion.util';
import { parseBill } from '../../modules/uploads/bill-parser.util';
import { detectFileType } from '../../modules/uploads/standard-parser.util';
import { readFileSync } from 'fs';
import { join } from 'path';

interface PermissionSeed {
  code: string;
  name: string;
  type: 'menu' | 'api' | 'action';
  route?: string;
}

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly permissions: Repository<Permission>,
    @InjectRepository(RolePermission) private readonly rolePermissions: Repository<RolePermission>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(ProfitConfig) private readonly profitConfigs: Repository<ProfitConfig>,
    @InjectRepository(FinanceCategory) private readonly financeCategories: Repository<FinanceCategory>,
    @InjectRepository(SimulationRule) private readonly simulationRules: Repository<SimulationRule>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductSku) private readonly productSkus: Repository<ProductSku>,
    @InjectRepository(StandardCategory) private readonly standardCategories: Repository<StandardCategory>,
    @InjectRepository(CategoryMappingRule) private readonly categoryMappingRules: Repository<CategoryMappingRule>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.seedPlatforms();
      await this.seedRoles();
      await this.seedPermissions();
      await this.seedProfitConfigs();
      await this.seedFinanceCategories();
      await this.seedStandardCategories();
      await this.seedSimulationRules();
      await this.migrateProductSkus();
      await this.backfillDateTime();
      await this.backfillReclassify();
      await this.backfillRound8Reclassify();
      // 注意：backfillRound9Cleanup 是一次性迁移（删除旧的「手动调整」全量覆盖流），
      // 第十轮起「手动调整-*」是合法的增量调整/手工投流流，不能在每次启动时删除。
      await this.backfillPriceBaseline();
      await this.backfillCleanupStaleBills();
      await this.backfillOrderNos();
      await this.backfillRound15CloudPending();
      await this.backfillRound16RecordKeys();
      await this.backfillRound17MigrateNoAd();
      await this.backfillRound17RuleVersions();
      await this.backfillRound17SourceSheets();
      await this.backfillRound18DetectedTypes();
      await this.backfillRound21AdLinkage();
      await this.backfillRound23Reclassify();
      await this.backfillRound22Dedup();
      await this.backfillRound24Mapping();
      await this.backfillMapPendingAd();
      await this.backfillRound28SkuAdSource();
      await this.backfillJstUniqueKeys();
      await this.seedSuperAdmin();
      this.logger.log('初始化数据完成');
    } catch (e) {
      this.logger.error('初始化数据失败：' + (e as Error).message);
    }
  }

  private async seedPlatforms() {
    const seeds = [
      { code: 'pinduoduo', name: '拼多多', sortOrder: 1 },
      { code: 'tmall', name: '天猫', sortOrder: 2 },
      { code: 'douyin', name: '抖音', sortOrder: 3 },
      { code: 'xiaohongshu', name: '小红书', sortOrder: 4 },
    ];
    for (const s of seeds) {
      const exists = await this.platforms.findOne({ where: { code: s.code } });
      if (!exists) await this.platforms.save(this.platforms.create({ ...s, status: 1 }));
    }
  }

  private async seedRoles() {
    const seeds = [
      { code: ROLE_CODES.SUPER_ADMIN, name: '超级管理员', description: '全部权限，可管理用户/角色/平台/警戒线' },
      { code: ROLE_CODES.ADMIN, name: '管理员', description: '上传数据、查看全部平台、修改部分配置' },
      { code: ROLE_CODES.FINANCE, name: '财务', description: '上传账单、查看利润/工资/汇总' },
      { code: ROLE_CODES.OPERATION, name: '运营', description: '查看并上传被授权平台数据' },
      { code: ROLE_CODES.VIEWER, name: '普通查看', description: '只读查看总看板与被授权平台' },
    ];
    for (const s of seeds) {
      const exists = await this.roles.findOne({ where: { code: s.code } });
      if (!exists) await this.roles.save(this.roles.create({ ...s, isBuiltin: 1 }));
    }
  }

  private async seedPermissions() {
    const seeds: PermissionSeed[] = [
      { code: 'dashboard:view', name: '总看板查看', type: 'menu', route: '/dashboard' },
      { code: 'dashboard:export', name: '看板导出', type: 'action' },
      { code: 'platform:view', name: '平台详情查看', type: 'menu', route: '/platform' },
      { code: 'platform:manage', name: '平台管理', type: 'menu', route: '/platform-manage' },
      { code: 'upload:view', name: '上传记录查看', type: 'menu', route: '/upload' },
      { code: 'upload:create', name: '账单上传', type: 'action' },
      { code: 'summary:view', name: '汇总查看', type: 'menu', route: '/summary' },
      { code: 'salary:view', name: '工资查看', type: 'menu', route: '/salary' },
      { code: 'salary:manage', name: '工资管理', type: 'action' },
      { code: 'alert:view', name: '警戒线查看', type: 'menu', route: '/alert' },
      { code: 'alert:manage', name: '警戒线设置', type: 'action' },
      { code: 'report:view', name: '报表查看', type: 'menu', route: '/report' },
      { code: 'report:export', name: '报表导出', type: 'action' },
      { code: 'user:view', name: '用户查看', type: 'menu', route: '/user' },
      { code: 'user:manage', name: '用户管理', type: 'action' },
      { code: 'role:view', name: '角色查看', type: 'menu', route: '/role' },
      { code: 'role:manage', name: '角色管理', type: 'action' },
      { code: 'log:view', name: '日志查看', type: 'menu', route: '/log' },
      { code: 'setting:manage', name: '系统设置', type: 'menu', route: '/setting' },
      { code: 'cost:view', name: '基础成本查看', type: 'menu', route: '/cost' },
      { code: 'cost:manage', name: '基础成本管理', type: 'action' },
      { code: 'simulation:view', name: '活动测算查看', type: 'menu', route: '/simulation' },
      { code: 'simulation:manage', name: '活动测算管理', type: 'action' },
    ];

    const byCode = new Map<string, Permission>();
    for (const s of seeds) {
      let p = await this.permissions.findOne({ where: { code: s.code } });
      if (!p) p = await this.permissions.save(this.permissions.create(s));
      byCode.set(s.code, p);
    }

    // 角色-权限映射
    const mapping: Record<string, string[]> = {
      [ROLE_CODES.SUPER_ADMIN]: seeds.map((s) => s.code),
      [ROLE_CODES.ADMIN]: [
        'dashboard:view', 'dashboard:export', 'platform:view', 'platform:manage',
        'upload:view', 'upload:create', 'summary:view',
        'salary:view', 'salary:manage', 'alert:view', 'alert:manage',
        'report:view', 'report:export', 'user:view', 'role:view', 'log:view', 'setting:manage',
        'cost:view', 'cost:manage', 'simulation:view', 'simulation:manage',
      ],
      [ROLE_CODES.FINANCE]: [
        'dashboard:view', 'dashboard:export', 'platform:view',
        'upload:view', 'upload:create', 'summary:view',
        'salary:view', 'alert:view', 'report:view', 'report:export',
        'cost:view', 'cost:manage', 'simulation:view',
      ],
      [ROLE_CODES.OPERATION]: [
        'dashboard:view', 'platform:view', 'upload:view', 'upload:create', 'summary:view',
        'simulation:view',
      ],
      [ROLE_CODES.VIEWER]: ['dashboard:view', 'platform:view'],
    };

    for (const [roleCode, permissionCodes] of Object.entries(mapping)) {
      const role = await this.roles.findOne({ where: { code: roleCode } });
      if (!role) continue;
      for (const code of permissionCodes) {
        const perm = byCode.get(code);
        if (!perm) continue;
        const exists = await this.rolePermissions.findOne({
          where: { roleId: role.id, permissionId: perm.id },
        });
        if (!exists) await this.rolePermissions.save({ roleId: role.id, permissionId: perm.id });
      }
    }
  }

  private async seedProfitConfigs() {
    // 警戒线不再凭空预置百分比：只为每个平台建一条空配置（confirmed=0），
    // 具体阈值由用户在「警戒线」页手工设置或按建议值确认后生效。
    const platforms = await this.platforms.find();
    for (const platform of platforms) {
      const exists = await this.profitConfigs.findOne({
        where: { platformId: platform.id, dimension: 'month' },
      });
      if (!exists) {
        await this.profitConfigs.save(
          this.profitConfigs.create({
            platformId: platform.id,
            dimension: 'month',
            confirmed: 0,
            source: null,
          }),
        );
      }
    }
  }

  private async seedFinanceCategories() {
    const count = await this.financeCategories.count();
    if (count > 0) return;

    const create = async (
      name: string,
      type: string,
      level: number,
      parentId: number | null,
      rollup: string | null,
      sortOrder: number,
    ) =>
      this.financeCategories.save(
        this.financeCategories.create({ platformId: null, parentId, name, type, level, rollup, sortOrder }),
      );

    const income = await create('收入', 'income', 1, null, null, 1);
    const expense = await create('支出', 'expense', 1, null, null, 2);
    const nonPnl = await create('非损益', 'non_pnl', 1, null, null, 3);
    await create('销售收入', 'income', 2, income.id, 'revenue', 1);
    await create('退款', 'income', 2, income.id, 'refund', 2);
    await create('投流费用', 'expense', 2, expense.id, 'ad', 1);
    await create('物流费用', 'expense', 2, expense.id, 'logistics', 2);
    await create('其他费用', 'expense', 2, expense.id, 'other', 3);
    await create('提现', 'non_pnl', 2, nonPnl.id, 'withdrawal', 1);
    await create('内部转账', 'non_pnl', 2, nonPnl.id, null, 2);
    await create('账户充值', 'non_pnl', 2, nonPnl.id, null, 3);
    await create('余额调拨', 'non_pnl', 2, nonPnl.id, null, 4);
  }

  /** 标准财务类目字典 + 原始项目映射规则（第十六轮 §6）：分类规则的唯一来源 */
  private async seedStandardCategories() {
    // 标准类目：code / l1 / l2 / 计入各指标
    const cats: Array<[string, string, string, 'income' | 'expense' | 'both', number, number, number, number, number, number]> = [
      // [code, l1, l2, direction, inRevenue, inRefund, inAd, inLogistics, inOther, inProfit]
      ['REVENUE_GOODS', 'revenue', '商品销售收入', 'income', 1, 0, 0, 0, 0, 1],
      ['REVENUE_SUBSIDY', 'revenue', '平台补贴/优惠券收入', 'income', 1, 0, 0, 0, 0, 1],
      ['REVENUE_FEE_RETURN', 'revenue', '平台费用返还', 'income', 1, 0, 0, 0, 0, 1],
      ['REVENUE_APPEAL', 'revenue', '申诉补回', 'income', 1, 0, 0, 0, 0, 1],
      ['REVENUE_SHIPPING', 'revenue', '运费收入', 'income', 1, 0, 0, 0, 0, 1],
      ['REVENUE_OTHER', 'revenue', '其他销售收入', 'income', 1, 0, 0, 0, 0, 1],
      ['REFUND_GOODS', 'refund', '商品退款', 'expense', 0, 1, 0, 0, 0, 1],
      ['REFUND_COUPON', 'refund', '优惠券退款扣回', 'expense', 0, 1, 0, 0, 0, 1],
      ['REFUND_REVERSAL', 'refund', '退款冲回', 'income', 0, 1, 0, 0, 0, 1],
      ['REFUND_SUBSIDY', 'refund', '平台补贴追回', 'expense', 0, 1, 0, 0, 0, 1],
      ['REFUND_SHIPPING', 'refund', '运费退款', 'expense', 0, 1, 0, 0, 0, 1],
      ['REFUND_FEE', 'other', '退款手续费', 'expense', 0, 0, 0, 0, 1, 1],
      ['AD_GOODS', 'ad', '商品推广', 'expense', 0, 0, 1, 0, 0, 1],
      ['AD_OTHER', 'ad', '其他广告消耗', 'expense', 0, 0, 1, 0, 0, 1],
      ['LOGISTICS_CLOUD_EXPRESS', 'logistics', '云仓快递费', 'expense', 0, 0, 0, 1, 0, 1],
      ['LOGISTICS_CLOUD_OP', 'logistics', '云仓操作费', 'expense', 0, 0, 0, 1, 0, 1],
      ['LOGISTICS_INTERCEPT', 'logistics', '拦截整理入库费', 'expense', 0, 0, 0, 1, 0, 1],
      ['LOGISTICS_PLATFORM', 'logistics', '平台寄件/快递服务费', 'expense', 0, 0, 0, 1, 0, 1],
      ['LOGISTICS_INSURANCE', 'logistics', '退换货运费险', 'expense', 0, 0, 0, 1, 0, 1],
      ['LOGISTICS_RECHARGE', 'logistics', '拼多多充值/起件费', 'expense', 0, 0, 0, 1, 0, 1],
      ['LOGISTICS_OTHER', 'logistics', '其他物流费', 'expense', 0, 0, 0, 1, 0, 1],
      ['OTHER_COMMISSION', 'other', '平台佣金', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_TECH', 'other', '技术服务费', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_PAYMENT', 'other', '支付手续费', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_SOFTWARE', 'other', '软件服务费', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_INSTALLMENT', 'other', '月付/分期贴息', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_POINTS', 'other', '积分费用', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_AFTERSALE', 'other', '售后服务费', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_PENALTY', 'other', '违约扣款', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_INSURANCE', 'other', '保险费', 'expense', 0, 0, 0, 0, 1, 1],
      ['OTHER_OTHER', 'other', '其他经营费用', 'expense', 0, 0, 0, 0, 1, 1],
      ['WITHDRAWAL', 'withdrawal', '资金划转', 'both', 0, 0, 0, 0, 0, 0],
    ];

    for (let i = 0; i < cats.length; i++) {
      const [code, l1, l2, direction, inRevenue, inRefund, inAd, inLogistics, inOther, inProfit] = cats[i];
      const exists = await this.standardCategories.findOne({ where: { code } });
      if (!exists) {
        await this.standardCategories.save(
          this.standardCategories.create({
            code,
            l1,
            l2,
            direction,
            inRevenue,
            inRefund,
            inAd,
            inLogistics,
            inOther,
            inExpense: inAd || inLogistics || inOther ? 1 : 0,
            inProfit,
            enabled: 1,
            sortOrder: i + 1,
          }),
        );
      }
    }

    // 原始项目 → 标准类目 的映射规则（迁移自 flow-classifier 内置规则，按优先级）
    if ((await this.categoryMappingRules.count()) > 0) return;
    const rules: Array<[number, string | null, string | null, string | null, string]> = [
      // [priority, rawType, keywordPattern, direction, categoryCode]（priority 越小越优先）
      [1, '在线寄件费', null, 'income', 'LOGISTICS_PLATFORM'],
      [2, '转账', '代扣', 'income', 'REVENUE_FEE_RETURN'],
      [3, null, '提现|充值|调拨|冻结|解冻|余额|支付宝转账|转入公司账户|提现到银行卡', null, 'WITHDRAWAL'],
      [10, null, '申诉补回|申诉成功|补回', null, 'REVENUE_APPEAL'],
      [15, null, '退款.*退分账|退款冲回|退款后退分账', null, 'REFUND_REVERSAL'],
      [20, null, '分账返还|平台服务费返还|退分账', null, 'REVENUE_FEE_RETURN'],
      [25, null, '售后费用|售后补偿|延迟发货|虚假发货|运费补偿|赔付|小额打款', null, 'OTHER_AFTERSALE'],
      [30, null, '退款|售后|仅退款', null, 'REFUND_GOODS'],
      [35, null, '投流|广告|推广|直通车|万相台|引力魔方|千川|消耗|达人佣金|淘宝客', null, 'AD_OTHER'],
      [40, null, '物流|快递|运费|仓储|配送|操作费|寄件', null, 'LOGISTICS_PLATFORM'],
      [45, null, '服务费返还|返还|退回|返款', null, 'REVENUE_FEE_RETURN'],
      [50, null, '佣金|技术服务费|技术费|手续费|分账|收费|罚款|服务费|淘金币|公益|贴息|体验提升|月付|代扣返点|返点|积分', null, 'OTHER_OTHER'],
      [55, null, '交易收入|货款|入账|销售收入|成交收入|优惠券结算|补贴|收入', null, 'REVENUE_GOODS'],
    ];
    for (const [priority, rawType, keywordPattern, direction, categoryCode] of rules) {
      await this.categoryMappingRules.save(
        this.categoryMappingRules.create({
          platformId: null,
          fileType: null,
          sheetType: null,
          rawType,
          keywordPattern,
          direction,
          categoryCode,
          priority,
          effectiveFrom: null,
          effectiveTo: null,
          version: 1,
          enabled: 1,
          createdBy: null,
          updatedBy: null,
        }),
      );
    }
  }

  private async seedSimulationRules() {
    const tmall = await this.platforms.findOne({ where: { code: 'tmall' } });
    if (!tmall) return;
    const exists = await this.simulationRules.findOne({
      where: { name: '天猫常规活动', platformId: tmall.id },
    });
    if (exists) return;
    // 天猫正式公式的默认参数（来自用户提供的实际到手测算表）
    await this.simulationRules.save(
      this.simulationRules.create({
        name: '天猫常规活动',
        platformId: tmall.id,
        discount: 0.85,
        commissionRate: 0.04,
        adRate: 0,
        logisticsFee: 0,
        otherFee: 0,
        shopCoupon: 0,
        platformCoupon: 0,
        platformSubsidyRate: 0,
        techServiceRate: 0,
        giftCost: 0,
        packingFee: 0,
        extra: {
          tmall: {
            followCoupon: 5,
            fullReductionAmount: 30,
            fullReductionThreshold: 200,
            taobaoCoinsRate: 0.06,
            installmentRate: 0.018,
            pointsRate: 0.005,
            yitaoRate: 0.015,
            baseSoftwareRate: 0.006,
            growthServiceFee: 0,
          },
        },
        createdBy: null,
      }),
    );
  }

  /** 把旧的 xrz-01/03/05 三个独立产品迁移为 XRZ 产品下的三个规格（换算系数 1/3/5） */
  private async migrateProductSkus() {
    const existing = await this.products.findOne({ where: { code: 'XRZ' } });
    if (existing) return;

    const all = await this.products.find();
    const oldNames = ['xrz-01', 'xrz-03', 'xrz-05'];
    const oldProducts = all.filter((p) => oldNames.includes((p.name || '').toLowerCase()));
    const byLower = new Map(oldProducts.map((p) => [p.name.toLowerCase(), p]));

    if (!oldProducts.length) return; // 没有旧 xrz 产品，不迁移

    const product = await this.products.save(
      this.products.create({
        code: 'XRZ',
        name: '如知仙人掌面膜',
        spec: null,
        cost: 0,
        price: 0,
        packingCost: 0,
        platformId: null,
        status: 1,
      }),
    );

    const specs = [
      { sku: 'XRZ-01', name: '1盒装', conversionFactor: 1 },
      { sku: 'XRZ-03', name: '3盒装', conversionFactor: 3 },
      { sku: 'XRZ-05', name: '5盒装', conversionFactor: 5 },
    ];
    for (const s of specs) {
      const old = byLower.get(s.sku.toLowerCase());
      await this.productSkus.save(
        this.productSkus.create({
          productId: product.id,
          sku: s.sku,
          name: s.name,
          conversionFactor: s.conversionFactor,
          cost: old ? Number(old.cost ?? 0) : 0,
          packingCost: old ? Number(old.packingCost ?? 0) : 0,
          processingFee: 0,
          price: old ? Number(old.price ?? 0) : 0,
          status: 1,
        }),
      );
    }

    // 删除旧产品（已被规格取代）
    await this.products.delete(oldProducts.map((p) => p.id));
    this.logger.log(`已迁移 XRZ 产品及 ${specs.length} 个规格`);
  }

  /** 回填历史数据：把标准流水里存成 Excel 日期序号的发生时间转为文本日期（一次性） */
  private async backfillDateTime() {
    try {
      const rows = await this.dataSource.query(
        `SELECT id, occur_time FROM standard_flows WHERE occur_time IS NOT NULL AND occur_time LIKE '%.%'`,
      );
      let converted = 0;
      for (const r of rows) {
        const n = parseFloat(String(r.occur_time));
        if (!isFinite(n) || n <= 0) continue;
        const days = Math.floor(n);
        const totalSeconds = Math.round((n - days) * 86400);
        const d = new Date(Date.UTC(1899, 11, 30) + days * 86400000);
        if (isNaN(d.getTime())) continue;
        const p = (x: number) => String(x).padStart(2, '0');
        const s = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(Math.floor(totalSeconds / 3600))}:${p(Math.floor((totalSeconds % 3600) / 60))}:${p(totalSeconds % 60)}`;
        await this.dataSource.query('UPDATE standard_flows SET occur_time = ? WHERE id = ?', [s, r.id]);
        converted++;
      }
      if (converted) this.logger.log(`已回填 ${converted} 条发生时间`);
    } catch (e) {
      this.logger.warn('发生时间回填失败：' + (e as Error).message);
    }
  }

  /** 回填：重新分类天猫「转账」被误判为提现/资金划转的记录（代扣款按用途归经营费用） */
  private async backfillReclassify() {
    try {
      const misclassified = await this.dataSource.query(
        `SELECT COUNT(*) AS c FROM standard_flows
         WHERE category_l1 = 'withdrawal' AND raw_type = '转账'
           AND (remark LIKE '%代扣%' OR remark LIKE '%佣金%' OR remark LIKE '%寄件%' OR remark LIKE '%体验%' OR remark LIKE '%积分%' OR remark LIKE '%返点%')`,
      );
      if (Number(misclassified[0]?.c ?? 0) === 0) return;

      const rows = await this.dataSource.query(
        `SELECT id, raw_type, description, remark, direction FROM standard_flows WHERE category_l1 = 'withdrawal' AND raw_type = '转账'`,
      );
      let changed = 0;
      for (const r of rows) {
        const c = classifyFlow(
          { rawType: r.raw_type, description: r.description, remark: r.remark, direction: r.direction },
          undefined,
        );
        await this.dataSource.query(
          'UPDATE standard_flows SET category_l1 = ?, category_l2 = ?, is_transfer = ?, in_pnl = ? WHERE id = ?',
          [c.categoryL1, c.categoryL2, c.isTransfer ? 1 : 0, c.inPnl ? 1 : 0, r.id],
        );
        changed++;
      }
      this.logger.log(`已重新分类 ${changed} 条天猫代扣款`);
    } catch (e) {
      this.logger.warn('代扣款重新分类失败：' + (e as Error).message);
    }
  }

  /** 第八轮：修正分类规则后，重新归类受影响的历史流水（申诉补回/售后补偿/费用退回/小额打款） */
  private async backfillRound8Reclassify() {
    try {
      const rows = await this.dataSource.query(
        `SELECT id, raw_type, description, remark, direction FROM standard_flows
         WHERE (source_file_role IS NULL OR source_file_role <> '汇总核验')
           AND (raw_type IN ('扣款', '在线寄件费')
            OR (raw_type = '其他' AND category_l1 = 'refund')
            OR (raw_type = '转账' AND direction = 'income' AND remark LIKE '%代扣%')
            OR raw_type LIKE '%退分账%')`,
      );
      let changed = 0;
      for (const r of rows) {
        const c = classifyFlow(
          { rawType: r.raw_type, description: r.description, remark: r.remark, direction: r.direction },
          undefined,
        );
        await this.dataSource.query(
          'UPDATE standard_flows SET category_l1 = ?, category_l2 = ?, is_transfer = ?, in_pnl = ? WHERE id = ?',
          [c.categoryL1, c.categoryL2, c.isTransfer ? 1 : 0, c.inPnl ? 1 : 0, r.id],
        );
        changed++;
      }
      if (changed) this.logger.log(`第八轮分类修正：重新分类 ${changed} 条流水`);
    } catch (e) {
      this.logger.warn('第八轮分类修正失败：' + (e as Error).message);
    }
  }

  /** 第九轮：删除拼多多「手动调整」汇总流（覆盖了原始账单流水，需恢复 CSV 导入以支持逐单对账） */
  private async backfillRound9Cleanup() {
    try {
      const rows = await this.dataSource.query(
        `SELECT id FROM standard_flows
         WHERE raw_type LIKE '手动调整-%'
           AND platform_id IN (SELECT id FROM platforms WHERE code = 'pinduoduo')`,
      );
      if (rows.length) {
        await this.dataSource.query('DELETE FROM standard_flows WHERE id IN (' + rows.map((r: any) => r.id).join(',') + ')');
        this.logger.log(`第九轮清理：删除拼多多「手动调整」汇总流 ${rows.length} 条`);
      }
    } catch (e) {
      this.logger.warn('第九轮清理失败：' + (e as Error).message);
    }
  }

  /** 第十二轮：为已有规格生成价格成本初始历史基线（避免只有当前值、无历史版本） */
  private async backfillPriceBaseline() {
    try {
      const skus = await this.dataSource.query(`SELECT id, price, cost, packing_cost FROM product_skus`);
      let created = 0;
      for (const s of skus) {
        const has = await this.dataSource.query(`SELECT COUNT(*) AS c FROM sku_price_versions WHERE sku_id = ?`, [s.id]);
        if (Number(has[0]?.c ?? 0) > 0) continue;
        await this.dataSource.query(
          `INSERT INTO sku_price_versions (sku_id, platform_id, effective_from, effective_to, price, cost, packing_cost, change_reason, created_by, created_at)
           VALUES (?, NULL, '2026-01-01', NULL, ?, ?, ?, '初始基线', NULL, datetime('now'))`,
          [s.id, Number(s.price ?? 0), Number(s.cost ?? 0), Number(s.packing_cost ?? 0)],
        );
        created++;
      }
      if (created) this.logger.log(`价格成本基线：为 ${created} 个规格生成初始历史版本`);
    } catch (e) {
      this.logger.warn('价格成本基线失败：' + (e as Error).message);
    }
  }

  /** 第十二轮：清理批次已删除（upload_records 不存在）的失效云仓账单，避免「物流待确认」误报 */
  private async backfillCleanupStaleBills() {
    try {
      const rows = await this.dataSource.query(
        `SELECT b.id FROM logistics_bills b LEFT JOIN upload_records u ON u.id = b.batch_id WHERE u.id IS NULL`,
      );
      if (rows.length) {
        const ids = rows.map((r: any) => r.id);
        await this.dataSource.query(`DELETE FROM logistics_intercept_allocations WHERE bill_id IN (${ids.join(',')})`);
        await this.dataSource.query(`DELETE FROM logistics_bills WHERE id IN (${ids.join(',')})`);
        this.logger.log(`清理失效云仓账单 ${ids.length} 条`);
      }
    } catch (e) {
      this.logger.warn('清理失效云仓账单失败：' + (e as Error).message);
    }
  }

  /** 回填：修复订单号/流水号被存成浮点科学计数法的问题，从备注里提取长数字还原 */
  private async backfillOrderNos() {
    try {
      const rows = await this.dataSource.query(
        `SELECT id, order_no, remark, description FROM standard_flows
         WHERE order_no LIKE '%e+%' OR order_no LIKE '%E+%' OR order_no LIKE '%e-%' OR order_no LIKE '%E-%'`,
      );
      let fixed = 0;
      for (const r of rows) {
        const text = `${r.remark ?? ''} ${r.description ?? ''}`;
        const m = text.match(/\d{15,}/);
        if (m) {
          await this.dataSource.query('UPDATE standard_flows SET order_no = ? WHERE id = ?', [m[0], r.id]);
          fixed++;
        }
      }
      if (fixed) this.logger.log(`已修复 ${fixed} 条订单号科学计数法`);
    } catch (e) {
      this.logger.warn('订单号回填失败：' + (e as Error).message);
    }
  }

  /**
   * 第十五轮：云仓 2026-08 账单中「其他」平台 5 单（18.50）曾被手工归入拼多多，
   * 导致拼多多物流多算 18.50（1171.99 而非 1153.49）。按源文件「其他」的物流单号恢复为待确认。
   * 幂等：只回退仍挂在拼多多（pending=0）的行，恢复后下次启动不再重复处理。
   */
  private async backfillRound15CloudPending() {
    try {
      const others = [
        '79026188078740',
        '79026061737912',
        '79026188542030',
        '79027498710029',
        '79028204680519',
      ];
      const inClause = others.map(() => '?').join(',');
      const res: any = await this.dataSource.query(
        `UPDATE erp_orders SET pending = 1, platform_id = NULL
         WHERE logistics_no IN (${inClause}) AND ship_month = '2026-08' AND pending = 0`,
        others,
      );
      const affected = Number(res?.affectedRows ?? 0);
      if (affected > 0) this.logger.log(`云仓「其他」5 单已恢复为待确认（受影响 ${affected} 行）`);
    } catch (e) {
      this.logger.warn('云仓「其他」回退失败：' + (e as Error).message);
    }
  }

  /** 第十六轮：为历史流水回填记录唯一键（平台+流水号/订单号+时间+金额+类型+方向），用于防重复入账 */
  private async backfillRound16RecordKeys() {
    try {
      const crypto = require('crypto') as typeof import('crypto');
      const rows = await this.dataSource.query(
        `SELECT id, platform_id, flow_no, order_no, occur_time, raw_amount, raw_type, direction
         FROM standard_flows WHERE record_key IS NULL`,
      );
      if (!rows.length) return;
      for (const r of rows) {
        const parts = [
          String(r.platform_id),
          String(r.flow_no ?? r.order_no ?? ''),
          String(r.occur_time ?? ''),
          String(r.raw_amount ?? 0),
          String(r.raw_type ?? ''),
          String(r.direction ?? ''),
        ].join('|');
        const key = crypto.createHash('sha256').update(parts).digest('hex').slice(0, 32);
        await this.dataSource.query('UPDATE standard_flows SET record_key = ? WHERE id = ?', [key, r.id]);
      }
      this.logger.log(`回填记录唯一键 ${rows.length} 条`);
    } catch (e) {
      this.logger.warn('回填记录唯一键失败：' + (e as Error).message);
    }
  }

  /** 第十七轮：把 0 元手工投流记录（无备注）迁移为产品级「确认无投流」，避免 0 元被当成普通流水 */
  private async backfillRound17MigrateNoAd() {
    try {
      const rows = await this.dataSource.query(
        `SELECT id, month, platform_id, product_id FROM sku_ad_costs
         WHERE amount = 0 AND (note IS NULL OR note = '') AND product_id IS NOT NULL`,
      );
      let migrated = 0;
      for (const r of rows) {
        const exists = await this.dataSource.query(
          `SELECT id FROM ad_spend_confirmations WHERE month = ? AND platform_id = ? AND product_id = ? AND status = 'confirmed'`,
          [r.month, r.platform_id, r.product_id],
        );
        await this.dataSource.query('DELETE FROM sku_ad_costs WHERE id = ?', [r.id]);
        if (exists.length) continue;
        const now = new Date().toISOString();
        await this.dataSource.query(
          `INSERT INTO ad_spend_confirmations (month, platform_id, product_id, status, confirmed_by, confirmed_at, note, created_at, updated_at)
           VALUES (?, ?, ?, 'confirmed', NULL, ?, '由 0 元手工投流记录迁移', ?, ?)`,
          [r.month, r.platform_id, r.product_id, now, now, now],
        );
        migrated++;
      }
      if (migrated) this.logger.log(`迁移产品级无投流确认 ${migrated} 条`);
    } catch (e) {
      this.logger.warn('迁移产品级无投流确认失败：' + (e as Error).message);
    }
  }

  /** 第十七轮：为历史流水回填规则版本（历史流水都按 v1 规则分类） */
  private async backfillRound17RuleVersions() {
    try {
      const res: any = await this.dataSource.query(
        `UPDATE standard_flows SET rule_version = 1 WHERE rule_version IS NULL AND category_l1 IS NOT NULL`,
      );
      const affected = Number(res?.affectedRows ?? res?.changes ?? 0);
      if (affected > 0) this.logger.log(`回填规则版本 v1 ${affected} 条`);
    } catch (e) {
      this.logger.warn('回填规则版本失败：' + (e as Error).message);
    }
  }

  /** 第十七轮：回填历史流水的来源 Sheet（CSV 单 sheet=Sheet1；小红书 xlsx 按类目区分订单结算/其他服务款） */
  private async backfillRound17SourceSheets() {
    try {
      await this.dataSource.query(
        `UPDATE standard_flows SET source_sheet = 'Sheet1'
         WHERE source_sheet IS NULL AND batch_id IN (SELECT id FROM upload_records WHERE file_type = 'csv')`,
      );
      await this.dataSource.query(
        `UPDATE standard_flows SET source_sheet = '订单结算'
         WHERE source_sheet IS NULL AND batch_id IN (SELECT id FROM upload_records WHERE file_type IN ('xlsx','xls')) AND category_l1 IN ('revenue','refund')`,
      );
      await this.dataSource.query(
        `UPDATE standard_flows SET source_sheet = '其他服务款'
         WHERE source_sheet IS NULL AND batch_id IN (SELECT id FROM upload_records WHERE file_type IN ('xlsx','xls')) AND category_l1 = 'logistics'`,
      );
    } catch (e) {
      this.logger.warn('回填来源 Sheet 失败：' + (e as Error).message);
    }
  }

  /** 第十八轮：回填历史上传记录的识别文件类型（detected_type），用源文件重新识别 */
  private async backfillRound18DetectedTypes() {
    try {
      const records = await this.dataSource.query(
        `SELECT id, file_url, file_name FROM upload_records WHERE detected_type IS NULL AND file_url IS NOT NULL`,
      );
      let fixed = 0;
      for (const r of records) {
        try {
          const fullPath = join(process.cwd(), String(r.file_url).replace(/^\//, ''));
          const buf = readFileSync(fullPath);
          const parsed = await parseBill(buf, r.file_name ?? fullPath.split('/').pop());
          const detection = detectFileType(parsed.sheets[0]?.headers ?? []);
          await this.dataSource.query('UPDATE upload_records SET detected_type = ? WHERE id = ?', [detection.fileType, r.id]);
          fixed++;
        } catch {
          // 源文件缺失/无法读取时跳过
        }
      }
      if (fixed) this.logger.log(`回填识别文件类型 ${fixed} 条`);
    } catch (e) {
      this.logger.warn('回填识别文件类型失败：' + (e as Error).message);
    }
  }

  /**
   * 第二十一轮（单品投流联动）：① 隔离既有「无投流确认 + 正数投流」冲突记录；
   * ② 净颜清露精华液聚水潭款号 994403468201 此前被「忽略」导致产品级无投流无法联动，
   *    改映射到产品 4（如知净颜清露精华液）JY-05 规格。
   */
  private async backfillRound21AdLinkage() {
    try {
      // ① 隔离冲突投流（同一 月份+平台+产品 同时存在无投流确认与正数投流）
      const conflicts = await this.dataSource.query(
        `SELECT s.id FROM sku_ad_costs s
         JOIN ad_spend_confirmations c
           ON c.month = s.month AND c.platform_id = s.platform_id AND c.product_id = s.product_id
         WHERE c.status = 'confirmed' AND s.status = 'confirmed' AND s.amount > 0`,
      );
      let quarantined = 0;
      for (const r of conflicts) {
        await this.dataSource.query(
          `UPDATE sku_ad_costs SET status = 'conflict',
             note = CASE WHEN note IS NULL OR note = '' THEN '与无投流确认冲突，已隔离' ELSE note || '；与无投流确认冲突，已隔离' END
           WHERE id = ?`,
          [r.id],
        );
        quarantined++;
      }
      if (quarantined) this.logger.log(`隔离投流冲突 ${quarantined} 条`);

      // ② 净颜清露精华液 SKU 映射修复（幂等：只在仍为 ignored 时改）
      await this.dataSource.query(
        `UPDATE sku_aliases SET status = 'mapped', product_id = 4, sku_id = 5, ignoreReason = NULL
         WHERE platform_id = 1 AND platform_sku = '994403468201' AND status = 'ignored' AND sku_id IS NULL`,
      );
    } catch (e) {
      this.logger.warn('单品投流联动回填失败：' + (e as Error).message);
    }
  }

  /**
   * 第二十二轮（销售对账与平台账单修正）：
   * ① 抖音 9 月两个批次（抖店202609.csv 与 抖音9月.csv）流水重合，前者标记「汇总核验」不入账，避免重复累计；
   * ② 天猫 9 月充值流入标注「资金划转—充值」及排除原因（不参与销售/提现/经营统计）。
   */
  private async backfillRound22Dedup() {
    try {
      // ① 抖音 9 月重复批次：旧「抖音9月.csv」（动账明细，无费用字段）与 39 列「抖店202609.csv」（含平台服务费/佣金/站外推广费）流水重合，
      //    保留 39 列正式入账，把旧动账明细标记「汇总核验」不入账，避免收入/支出重复累计。
      //    幂等：每次启动都重写，避免被其它 reclassify 回填（如第八轮）把 in_pnl 改回 1。
      const dupRes: any = await this.dataSource.query(
        `UPDATE standard_flows SET in_pnl = 0, source_file_role = '汇总核验',
           exclusion_reason = '与抖店202609.csv(39列)流水重合，旧动账明细不重复入账'
         WHERE month = '2026-09' AND platform_id = 3 AND flow_no IS NOT NULL AND flow_no NOT LIKE "'%"
           AND batch_id IN (SELECT DISTINCT batch_id FROM standard_flows WHERE month = '2026-09' AND platform_id = 3 AND flow_no NOT LIKE "'%")`,
      );
      const dupAffected = Number(dupRes?.affectedRows ?? 0);
      if (dupAffected > 0) this.logger.log(`抖音9月旧动账明细 ${dupAffected} 条已标记汇总核验不入账`);

      // ② 天猫 9 月充值流入：标注类目与排除原因
      await this.dataSource.query(
        `UPDATE standard_flows SET category_l2 = '资金划转—充值', exclusion_reason = '账户充值，不属于销售或经营收支'
         WHERE month = '2026-09' AND platform_id = 2 AND direction = 'income' AND is_transfer = 1 AND raw_type LIKE '%充值%'`,
      );
    } catch (e) {
      this.logger.warn('销售对账与平台账单修正回填失败：' + (e as Error).message);
    }
  }

  /**
   * 第二十三轮（销售对账、上传批次与页面布局整改）：
   * ① 全平台「评价有礼/好评返现」等营销工具支出从提现/资金划转改为其他费用（进入经营总支出）；
   * ② 上传记录增加「计算状态」：真正汇总控制表（天猫8行汇总、抖音重复文件）标 verification，其余 formal。
   * （③ 抖音重复批次 in_pnl 回填由 backfillRound22Dedup 在本方法之后执行，保证顺序正确。）
   */
  private async backfillRound23Reclassify() {
    try {
      // ① 评价有礼/好评返现 → 其他费用（营销工具费用），不再进入提现/资金划转
      const res: any = await this.dataSource.query(
        `UPDATE standard_flows SET category_l1 = 'other', category_l2 = '营销工具费用/评价有礼', is_transfer = 0, in_pnl = 1, exclusion_reason = NULL
         WHERE (raw_type LIKE '%评价%' OR raw_type LIKE '%好评%' OR raw_type LIKE '%晒单%' OR remark LIKE '%评价有礼%' OR remark LIKE '%好评%')
           AND category_l1 = 'withdrawal'`,
      );
      const affected = Number(res?.affectedRows ?? 0);
      if (affected > 0) this.logger.log(`评价有礼 ${affected} 条已归入其他费用`);

      // ② 计算状态：真正汇总控制表标 verification（79 天猫8行汇总、76 抖音汇总/重复文件），其余 formal
      await this.dataSource.query(
        `UPDATE upload_records SET compute_status = 'verification' WHERE id IN (79, 76)`,
      );
      await this.dataSource.query(
        `UPDATE upload_records SET compute_status = 'formal' WHERE compute_status IS NULL`,
      );
    } catch (e) {
      this.logger.warn('第二十三轮回填失败：' + (e as Error).message);
    }
  }

  /**
   * 第二十四轮（销售对账差异确认与投流产品映射强制规则）：
   * ① 修正 SKU 别名：聚水潭 ERP 款号 954946150041 此前误映射到 仙人掌面膜 XRZ-01，
   *    实际是 如知莲花乳液 LHRY-30（旧「莲花乳液无投流」结论已作废，该产品 8 月既有销售又有投流）。
   */
  private async backfillRound24Mapping() {
    try {
      const res: any = await this.dataSource.query(
        `UPDATE sku_aliases SET product_id = 8, sku_id = 7, ignoreReason = NULL
         WHERE platform_id = 1 AND platform_sku = '954946150041' AND sku_id = 1`,
      );
      const affected = Number(res?.affectedRows ?? 0);
      if (affected > 0) this.logger.log(`SKU 别名 954946150041 已修正映射到 莲花乳液 LHRY-30`);
    } catch (e) {
      this.logger.warn('第二十四轮 SKU 映射修正失败：' + (e as Error).message);
    }
  }

  /** 单品投流待确认记录按商品名关键词自动归到已有标准产品（幂等） */
  private async backfillMapPendingAd() {
    try {
      const products = await this.products.find();
      const pending: any[] = await this.dataSource.query(`SELECT id, product_name FROM sku_ad_costs WHERE status = 'pending'`);
      let mapped = 0;
      for (const a of pending) {
        const name = String(a.product_name ?? '');
        const norm = normalizeProductName(name);
        const cat = extractCategory(norm);
        if (!cat) continue;
        let best: { id: number; len: number } | null = null;
        for (const p of products) {
          const pn = normalizeProductName(p.name);
          if (!pn || extractCategory(pn) !== cat) continue;
          if (norm.includes(pn) || pn.includes(norm)) {
            if (!best || pn.length > best.len) best = { id: p.id, len: pn.length };
          }
        }
        if (best) {
          await this.dataSource.query(`UPDATE sku_ad_costs SET product_id = ?, status = 'confirmed' WHERE id = ?`, [best.id, a.id]);
          mapped++;
        }
      }
      if (mapped) this.logger.log(`单品投流待确认 ${mapped} 条已按名称自动归到标准产品`);
    } catch (e) {
      this.logger.warn('单品投流待确认自动映射失败：' + (e as Error).message);
    }
  }

  /** 第二十八轮：回填单品投流 source 列（file_hash 非空 或 拼多多推广报表备注「商品ID …」=文件导入，否则=手工录入） */
  private async backfillRound28SkuAdSource() {
    try {
      await this.dataSource.query(`UPDATE sku_ad_costs SET source = 'file', voided = 0 WHERE (file_hash IS NOT NULL AND file_hash != '') OR note LIKE '商品ID %'`);
      await this.dataSource.query(`UPDATE sku_ad_costs SET source = 'manual', voided = 0 WHERE (file_hash IS NULL OR file_hash = '') AND (note IS NULL OR note NOT LIKE '商品ID %')`);
      this.logger.log('单品投流 source/voided 已回填');
    } catch (e) {
      this.logger.warn('单品投流 source 回填失败：' + (e as Error).message);
    }
  }

  /** 第三十五轮：回填聚水潭订单明细唯一键（内部订单号+子订单编号，缺失回退线上订单号+子订单编号+款号） */
  private async backfillJstUniqueKeys() {
    try {
      const crypto = require('crypto') as typeof import('crypto');
      const rows = await this.dataSource.query(
        `SELECT id, internal_order_no, online_order_no, sub_order_no, sku
         FROM jst_order_lines WHERE unique_key IS NULL`,
      );
      if (!rows.length) return;
      for (const r of rows) {
        const io = String(r.internal_order_no ?? '').trim();
        const ono = String(r.online_order_no ?? '').trim();
        const so = String(r.sub_order_no ?? '').trim();
        const sku = String(r.sku ?? '').trim();
        const composite = io ? `内部:${io}|子:${so}` : `线上:${ono}|子:${so}|款:${sku}`;
        const key = crypto.createHash('sha256').update(composite).digest('hex').slice(0, 32);
        await this.dataSource.query('UPDATE jst_order_lines SET unique_key = ? WHERE id = ?', [key, r.id]);
      }
      this.logger.log(`回填聚水潭订单唯一键 ${rows.length} 条`);
    } catch (e) {
      this.logger.warn('回填聚水潭订单唯一键失败：' + (e as Error).message);
    }
  }

  private async seedSuperAdmin() {
    const username = this.config.get<string>('admin.username') || 'admin';
    const exists = await this.users.findOne({ where: { username } });
    if (exists) return;

    const role = await this.roles.findOne({ where: { code: ROLE_CODES.SUPER_ADMIN } });
    const password = this.config.get<string>('admin.password') || 'admin123';
    const passwordHash = await bcrypt.hash(password, 10);

    await this.users.save(
      this.users.create({
        username,
        passwordHash,
        realName: '超级管理员',
        phone: this.config.get<string>('admin.phone') || null,
        roleId: role?.id ?? null,
        status: 1,
      }),
    );
    this.logger.log(`已创建初始超级管理员：${username}`);
  }
}

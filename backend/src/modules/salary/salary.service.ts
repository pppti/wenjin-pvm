import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Employee } from '../../database/entities/employee.entity';
import { EmployeePlatform } from '../../database/entities/employee-platform.entity';
import { SalaryData } from '../../database/entities/salary-data.entity';
import { SalaryAllocation } from '../../database/entities/salary-allocation.entity';
import { SalaryChangeLog } from '../../database/entities/salary-change-log.entity';
import { Platform } from '../../database/entities/platform.entity';
import { CreateEmployeeDto, UpdateEmployeeDto } from './dto/employee.dto';
import { SaveSalaryDto } from './dto/salary.dto';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Injectable()
export class SalaryService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(EmployeePlatform) private readonly employeePlatforms: Repository<EmployeePlatform>,
    @InjectRepository(SalaryData) private readonly salaryData: Repository<SalaryData>,
    @InjectRepository(SalaryAllocation) private readonly allocations: Repository<SalaryAllocation>,
    @InjectRepository(SalaryChangeLog) private readonly changeLogs: Repository<SalaryChangeLog>,
    @InjectRepository(Platform) private readonly platforms: Repository<Platform>,
    private readonly dataSource: DataSource,
  ) {}

  // ---------- 营销人员 ----------
  async listEmployees() {
    const list = await this.employees.find({ order: { id: 'DESC' } });
    const data: any[] = [];
    for (const e of list) {
      const pids = (await this.employeePlatforms.find({ where: { employeeId: e.id } })).map(
        (x) => x.platformId,
      );
      data.push({ ...e, platformIds: pids, scopeText: this.scopeText(e.scopeType) });
    }
    return data;
  }

  async createEmployee(dto: CreateEmployeeDto) {
    const e = await this.employees.save(
      this.employees.create({ name: dto.name, employeeNo: dto.employeeNo ?? null, scopeType: dto.scopeType ?? null, status: 1 }),
    );
    if (dto.platformIds?.length) await this.setEmployeePlatforms(e.id, dto.platformIds);
    return this.getEmployee(e.id);
  }

  async updateEmployee(id: number, dto: UpdateEmployeeDto) {
    const e = await this.employees.findOne({ where: { id } });
    if (!e) throw new NotFoundException('人员不存在');
    await this.employees.update(id, {
      name: dto.name ?? e.name,
      employeeNo: dto.employeeNo ?? e.employeeNo,
      scopeType: dto.scopeType !== undefined ? dto.scopeType : e.scopeType,
      status: dto.status ?? e.status,
    });
    if (dto.platformIds) await this.setEmployeePlatforms(id, dto.platformIds);
    return this.getEmployee(id);
  }

  async removeEmployee(id: number) {
    const e = await this.employees.findOne({ where: { id } });
    if (!e) throw new NotFoundException('人员不存在');
    await this.employeePlatforms.delete({ employeeId: id });
    await this.employees.delete(id);
    return { success: true };
  }

  // ---------- 工资 ----------
  async listSalary(month: string) {
    const list = await this.salaryData.find({ where: { month }, order: { id: 'DESC' } });
    const employees = await this.employees.find();
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const data: any[] = [];
    for (const s of list) {
      const allocs = await this.allocations.find({ where: { salaryId: s.id } });
      data.push({ ...s, employeeName: empMap.get(s.employeeId)?.name ?? '', allocations: allocs });
    }
    return data;
  }

  async saveSalary(dto: SaveSalaryDto, user?: AuthenticatedUser) {
    const employee = await this.employees.findOne({ where: { id: dto.employeeId } });
    if (!employee) throw new NotFoundException('人员不存在');

    const base = dto.baseSalary ?? 0;
    const commission = dto.commission ?? 0;
    const bonus = dto.bonus ?? 0;
    const insurance = dto.insurance ?? 0;
    const other = dto.other ?? 0;
    const total = base + commission + bonus + insurance + other;

    let record = await this.salaryData.findOne({
      where: { employeeId: dto.employeeId, month: dto.month },
    });
    const isUpdate = !!record;
    const beforeSnapshot = isUpdate
      ? {
          baseSalary: Number(record!.baseSalary),
          commission: Number(record!.commission),
          bonus: Number(record!.bonus),
          insurance: Number(record!.insurance),
          other: Number(record!.other),
          total: Number(record!.total),
        }
      : null;

    if (record) {
      await this.salaryData.update(record.id, {
        baseSalary: base,
        commission,
        bonus,
        insurance,
        other,
        total,
      });
    } else {
      record = await this.salaryData.save(
        this.salaryData.create({
          employeeId: dto.employeeId,
          month: dto.month,
          baseSalary: base,
          commission,
          bonus,
          insurance,
          other,
          total,
        }),
      );
    }

    await this.allocate(record.id, employee.id, dto.month, total, dto);

    // 修改日志：记录改前/改后金额与操作人，供「查看」追溯
    if (isUpdate && beforeSnapshot) {
      const afterSnapshot = { baseSalary: base, commission, bonus, insurance, other, total };
      await this.changeLogs.save(
        this.changeLogs.create({
          salaryId: record.id,
          employeeId: dto.employeeId,
          month: dto.month,
          beforeTotal: beforeSnapshot.total,
          afterTotal: total,
          beforeDetail: JSON.stringify(beforeSnapshot),
          afterDetail: JSON.stringify(afterSnapshot),
          operatorId: user?.userId ?? null,
        }),
      );
    }

    const allocs = await this.allocations.find({ where: { salaryId: record.id } });
    return { ...record, employeeName: employee.name, allocations: allocs };
  }

  /** 某条工资记录的修改历史（按时间倒序） */
  async listSalaryChanges(salaryId: number) {
    const logs = await this.changeLogs.find({ where: { salaryId }, order: { id: 'DESC' } });
    const users = await this.dataSource.query(`SELECT id, real_name FROM users`);
    const nameMap = new Map(users.map((u: any) => [Number(u.id), u.real_name || `#${u.id}`]));
    return logs.map((l) => ({
      ...l,
      operatorName: nameMap.get(l.operatorId ?? -1) ?? '系统',
      before: l.beforeDetail ? JSON.parse(l.beforeDetail) : null,
      after: l.afterDetail ? JSON.parse(l.afterDetail) : null,
    }));
  }

  async removeSalary(id: number) {
    const record = await this.salaryData.findOne({ where: { id } });
    if (!record) throw new NotFoundException('工资记录不存在');
    await this.allocations.delete({ salaryId: id });
    await this.salaryData.delete(id);
    return { success: true };
  }

  /** 批量沿用上月：把在职人员上月工资复制到目标月（已有记录跳过，不覆盖） */
  async batchCopySalary(fromMonth: string, toMonth: string) {
    const fromRecords = await this.salaryData.find({ where: { month: fromMonth } });
    const activeEmployees = await this.employees.find({ where: { status: 1 } });
    const activeIds = new Set(activeEmployees.map((e) => e.id));
    const empMap = new Map(activeEmployees.map((e) => [e.id, e.name]));

    const copied: string[] = [];
    const skipped: Array<{ name: string; reason: string }> = [];

    for (const r of fromRecords) {
      const name = empMap.get(r.employeeId) ?? String(r.employeeId);
      if (!activeIds.has(r.employeeId)) {
        skipped.push({ name, reason: '离职' });
        continue;
      }
      const exists = await this.salaryData.findOne({ where: { employeeId: r.employeeId, month: toMonth } });
      if (exists) {
        skipped.push({ name, reason: '本月已有记录' });
        continue;
      }
      const record = await this.salaryData.save(
        this.salaryData.create({
          employeeId: r.employeeId,
          month: toMonth,
          baseSalary: r.baseSalary,
          commission: r.commission,
          bonus: r.bonus,
          insurance: r.insurance,
          other: r.other,
          total: r.total,
          source: `沿用 ${fromMonth}`,
        }),
      );
      const allocs = await this.allocations.find({ where: { salaryId: r.id } });
      if (allocs.length) {
        const method = allocs[0].method;
        if (method === 'sales_ratio' || method === 'profit_ratio') {
          // 按目标月的「确认后净销售额/贡献毛利」重新计算分摊，不沿用上月比例（销售对账变化时工资分摊自动同步）
          await this.allocate(record.id, r.employeeId, toMonth, record.total, { allocationMethod: method } as SaveSalaryDto);
        } else {
          // manual/direct/even 等固定分摊方式原样复制
          await this.allocations.save(
            allocs.map((a) =>
              this.allocations.create({
                salaryId: record.id,
                platformId: a.platformId,
                amount: a.amount,
                ratio: a.ratio,
                method: a.method,
              }),
            ),
          );
        }
      }
      copied.push(name);
    }
    return { copied, skipped, fromMonth, toMonth };
  }

  /** 销售对账确认变化后，重新计算当月「按净销售额/贡献毛利比例」的工资分摊（工资总额不变，只更新平台分摊额）。
   *  无分摊方式的记录按净销售额比例补分摊，保证平台分摊合计 = 有效工资合计（§五）。 */
  async recalculateMonthAllocations(month: string) {
    const records = await this.salaryData.find({ where: { month } });
    let updated = 0;
    for (const r of records) {
      const allocs = await this.allocations.find({ where: { salaryId: r.id } });
      let method = allocs.length ? allocs[0].method : null;
      if (!allocs.length) method = 'sales_ratio'; // 无分摊方式 → 按净销售额比例补分摊
      if (method !== 'sales_ratio' && method !== 'profit_ratio') continue; // 固定分摊方式不随净销变化
      await this.allocate(r.id, r.employeeId, month, Number(r.total ?? 0), { allocationMethod: method } as SaveSalaryDto);
      updated++;
    }
    return { updated };
  }

  async summary(month: string) {
    const byPlatformRows = await this.dataSource.query(
      `SELECT sa.platform_id, SUM(sa.amount) amount
       FROM salary_allocations sa JOIN salary_data sd ON sd.id = sa.salary_id
       WHERE sd.month = ? GROUP BY sa.platform_id`,
      [month],
    );
    const byEmployeeRows = await this.dataSource.query(
      `SELECT employee_id, SUM(total) total FROM salary_data WHERE month = ? GROUP BY employee_id`,
      [month],
    );

    const platforms = await this.platforms.find();
    const nameMap = new Map(platforms.map((p) => [p.id, p.name]));
    const employees = await this.employees.find();
    const empMap = new Map(employees.map((e) => [e.id, e.name]));

    return {
      byPlatform: byPlatformRows.map((r: any) => ({
        platformId: Number(r.platform_id),
        name: nameMap.get(Number(r.platform_id)) ?? '',
        amount: Number(r.amount ?? 0),
      })),
      byEmployee: byEmployeeRows.map((r: any) => ({
        employeeId: Number(r.employee_id),
        name: empMap.get(Number(r.employee_id)) ?? '',
        total: Number(r.total ?? 0),
      })),
    };
  }

  // ---------- 分摊 ----------
  private async allocate(
    salaryId: number,
    employeeId: number,
    month: string,
    total: number,
    dto: SaveSalaryDto,
  ) {
    await this.allocations.delete({ salaryId });
    if (total <= 0) return;

    let method = dto.allocationMethod ?? 'manual';
    // 「公司公共」不再不分摊：按净销售额比例分摊到全平台，保证每位有效人员都有平台分摊（§五）
    if (method === 'public' || method === 'none') method = 'sales_ratio';

    // 工资分摊与「负责范围」解耦：全平台类方法用系统全部平台，指定类方法用表单指定平台
    const allPlatforms = await this.platforms.find();
    const allPids = allPlatforms.map((p) => p.id);
    const employeePids = (await this.employeePlatforms.find({ where: { employeeId } })).map(
      (x) => x.platformId,
    );

    let rows: Array<{ salaryId: number; platformId: number; amount: number; ratio: number; method: string }> = [];

    if (method === 'direct') {
      // 直接指定平台：100% 计入该平台
      const tid = dto.targetPlatformId;
      if (tid) {
        rows = [{ salaryId, platformId: tid, amount: total, ratio: 1, method }];
      }
    } else if (method === 'even') {
      // 指定平台平均分摊：优先用表单指定平台，否则用员工负责的平台
      const pids = dto.platformIds?.length ? dto.platformIds : employeePids;
      if (pids.length) {
        const per = total / pids.length;
        rows = pids.map((platformId) => ({ salaryId, platformId, amount: per, ratio: 1 / pids.length, method }));
      }
    } else if (method === 'manual' && dto.allocations?.length) {
      // 指定平台按自定义比例：比例合计必须等于 100%
      const valid = dto.allocations.filter((a) => (a.ratio ?? 0) > 0);
      const sumRatio = valid.reduce((acc, a) => acc + (a.ratio ?? 0), 0);
      if (Math.abs(sumRatio - 1) > 0.001) {
        throw new BadRequestException('手动比例合计必须等于 100%');
      }
      rows = valid.map((a) => ({
        salaryId,
        platformId: a.platformId,
        amount: total * (a.ratio ?? 0),
        ratio: a.ratio ?? 0,
        method,
      }));
    } else {
      // 全平台按净销售额/贡献毛利比例：用系统全部平台
      const weights = await this.platformWeights(month, allPids, method);
      const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);
      rows = weights.map((w) => ({
        salaryId,
        platformId: w.platformId,
        amount: totalWeight > 0 ? (total * w.weight) / totalWeight : total / Math.max(allPids.length, 1),
        ratio: totalWeight > 0 ? w.weight / totalWeight : 1 / Math.max(allPids.length, 1),
        method,
      }));
    }

    if (rows.length) await this.allocations.save(rows);
  }

  private async platformWeights(
    month: string,
    pids: number[],
    method: string,
  ): Promise<Array<{ platformId: number; weight: number }>> {
    // 工资分摊只按「当月最终确认」的净销售额/贡献毛利（销售对账确认值），与总看板同源，不使用 sales_data 旧表
    const recs = await this.dataSource.query(
      `SELECT platform_id, confirmed_revenue, confirmed_refund
       FROM sales_reconciliations WHERE month = ? AND status = 'confirmed' AND platform_id IN (${pids.map(() => '?').join(',')})`,
      [month, ...pids],
    );
    const netMap = new Map<number, number>();
    for (const r of recs as any[]) {
      netMap.set(Number(r.platform_id), Number(r.confirmed_revenue ?? 0) - Number(r.confirmed_refund ?? 0));
    }
    const exp = await this.dataSource.query(
      `SELECT platform_id,
              COALESCE(SUM(CASE WHEN category_l1='ad' THEN -std_amount ELSE 0 END),0) AS adCost,
              COALESCE(SUM(CASE WHEN category_l1='logistics' THEN -std_amount ELSE 0 END),0) AS logisticsCost,
              COALESCE(SUM(CASE WHEN category_l1='other' THEN -std_amount ELSE 0 END),0) AS otherCost
       FROM standard_flows WHERE month = ? AND platform_id IN (${pids.map(() => '?').join(',')}) AND in_pnl = 1
       GROUP BY platform_id`,
      [month, ...pids],
    );
    const expMap = new Map(exp.map((r: any) => [Number(r.platform_id), r]));

    return pids.map((pid) => {
      const netRevenue = netMap.get(pid) ?? 0;
      const e: any = expMap.get(pid) ?? {};
      const gross =
        netRevenue - Number(e.adCost ?? 0) - Number(e.logisticsCost ?? 0) - Number(e.otherCost ?? 0);
      // 净销售额比例 = 确认后净销售额；贡献毛利比例 = 净销售额 − 投流 − 物流 − 其他
      const weight = method === 'profit_ratio' ? gross : netRevenue;
      return { platformId: pid, weight: Math.max(weight, 0) };
    });
  }

  private async setEmployeePlatforms(employeeId: number, platformIds: number[]) {
    await this.employeePlatforms.delete({ employeeId });
    const rows = platformIds.map((platformId) => ({ employeeId, platformId }));
    if (rows.length) await this.employeePlatforms.save(rows);
  }

  private async getEmployee(id: number) {
    const e = await this.employees.findOne({ where: { id } });
    const pids = (await this.employeePlatforms.find({ where: { employeeId: id } })).map(
      (x) => x.platformId,
    );
    return { ...e, platformIds: pids, scopeText: this.scopeText(e?.scopeType ?? null) };
  }

  private scopeText(scopeType: string | null): string {
    if (scopeType === 'all') return '全部平台';
    if (scopeType === 'public') return '公司公共';
    if (scopeType === 'specific') return '指定平台';
    return '未配置';
  }
}

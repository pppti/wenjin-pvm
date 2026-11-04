import { Controller, Get, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { ReportService } from './report.service';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('report')
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  @Get('monthly')
  @RequirePermissions(PERMISSIONS.REPORT_VIEW)
  monthly(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reportService.monthly(month || this.currentMonth(), user);
  }

  @Get('export')
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  async export(
    @Query('month') month: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const m = month || this.currentMonth();
    const csv = await this.reportService.exportCsv(m, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report-${m}.csv"`);
    res.send(csv);
  }

  @Get('period')
  @RequirePermissions(PERMISSIONS.REPORT_VIEW)
  period(
    @Query('type') type: string,
    @Query('year') year: string,
    @Query('quarter') quarter: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reportService.period(type === 'year' ? 'year' : 'quarter', Number(year || new Date().getFullYear()), quarter ? Number(quarter) : undefined, user);
  }

  @Get('period/export')
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  async exportPeriod(
    @Query('type') type: string,
    @Query('year') year: string,
    @Query('quarter') quarter: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const t = type === 'year' ? 'year' : 'quarter';
    const y = Number(year || new Date().getFullYear());
    const q = quarter ? Number(quarter) : undefined;
    const csv = await this.reportService.exportPeriodCsv(t, y, q, user);
    const fn = t === 'year' ? `PVM经营年报_${y}` : `PVM经营季报_${y}-Q${q}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fn}.csv"`);
    res.send(csv);
  }

  private currentMonth(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}

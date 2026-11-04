import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { SummaryService } from './summary.service';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { ManualEditPlatformDataDto } from './dto/manual-edit.dto';

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

@Controller('summary')
export class SummaryController {
  constructor(private readonly summaryService: SummaryService) {}

  @Get('overview')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  overview(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.overview(month || currentMonth(), user);
  }

  @Get('expense-breakdown')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  expenseBreakdown(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.expenseBreakdown(month || currentMonth(), user);
  }

  @Get('period-summary')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  periodSummary(
    @Query('type') type: string,
    @Query('year') year: string,
    @Query('quarter') quarter: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.periodSummary(
      type === 'year' ? 'year' : 'quarter',
      Number(year || new Date().getFullYear()),
      quarter ? Number(quarter) : undefined,
      user,
    );
  }

  @Get('products')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  products(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.productProfit(month || currentMonth(), user);
  }

  @Get('product-ad-status')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  productAdStatus(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.productAdStatus(month || currentMonth(), user);
  }

  @Get('product-financial')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  productFinancial(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.productFinancial(month || currentMonth(), user);
  }

  @Get('platform/:platformId')
  @RequirePermissions(PERMISSIONS.PLATFORM_VIEW)
  platform(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.platformDetail(platformId, month || currentMonth(), user);
  }

  @Put('platform/:platformId/manual')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  manualEdit(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Body() dto: ManualEditPlatformDataDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.manualEditPlatformData(platformId, dto, user);
  }

  @Get('reconciliations')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  reconciliations(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.listReconciliations(month || currentMonth(), user);
  }

  @Get('erp-audit')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  erpAudit(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.erpAudit(month || currentMonth(), user);
  }

  @Get('reconciliation-bridge/:platformId')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  reconciliationBridge(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.reconciliationBridge(platformId, month || currentMonth(), user);
  }

  @Get('reconciliation-diff/:platformId')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  reconciliationDiff(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @Query('all') all: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.reconciliationDiff(platformId, month || currentMonth(), user, all === 'true');
  }

  @Put('reconciliation-diff/:platformId/confirm')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  confirmReconciliationDiff(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @Body() dto: { externalOrderNos: string[]; reason: string; note?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.confirmReconciliationDiff(platformId, month || currentMonth(), dto, user);
  }

  @Delete('reconciliation-diff/:platformId/confirm')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  revokeReconciliationDiff(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @Query('externalOrderNo') externalOrderNo: string,
  ) {
    return this.summaryService.revokeReconciliationDiff(platformId, month || currentMonth(), externalOrderNo);
  }

  @Get('no-ad-confirmations')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  noAdConfirmations(@Query('month') month: string) {
    return this.summaryService.listNoAdConfirmations(month || currentMonth());
  }

  @Post('no-ad-confirmations')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveNoAdConfirmation(
    @Body() dto: { platformId: number; month: string; note?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.saveNoAdConfirmation(dto.platformId, dto.month || currentMonth(), dto.note, user);
  }

  @Delete('no-ad-confirmations/:platformId')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  removeNoAdConfirmation(@Param('platformId', ParseIntPipe) platformId: number, @Query('month') month: string) {
    return this.summaryService.removeNoAdConfirmation(platformId, month || currentMonth());
  }

  // ---------- 产品级「确认无投流」（第十七轮 §6） ----------
  @Get('ad-spend-confirmations')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  adSpendConfirmations(@Query('month') month: string) {
    return this.summaryService.listAdSpendConfirmations(month || currentMonth());
  }

  @Post('ad-spend-confirmations')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveAdSpendConfirmation(
    @Body() dto: { platformId: number; month: string; productId?: number | null; note?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.saveAdSpendConfirmation(dto.platformId, dto.month || currentMonth(), dto.productId ?? null, dto.note, user);
  }

  @Delete('ad-spend-confirmations/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  revokeAdSpendConfirmation(@Param('id', ParseIntPipe) id: number) {
    return this.summaryService.revokeAdSpendConfirmation(id);
  }

  // ---------- 分类规则管理 + 版本历史（第十七轮 §8.2） ----------
  @Get('standard-categories')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  standardCategories() {
    return this.summaryService.listStandardCategories();
  }

  @Get('category-rules')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  categoryRules() {
    return this.summaryService.listCategoryRules();
  }

  @Post('category-rules')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveCategoryRule(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.saveCategoryRule(dto, user);
  }

  @Put('category-rules/:id/toggle')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  toggleCategoryRule(@Param('id', ParseIntPipe) id: number, @Body() dto: { enabled: number }) {
    return this.summaryService.toggleCategoryRule(id, dto.enabled);
  }

  @Get('reconcile-reminders')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  reconcileReminders(@CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.reconcileReminders(user);
  }

  @Get('reconciliation-verifications')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  verifications(@Query('platformId') platformId?: string, @Query('month') month?: string) {
    return this.summaryService.listVerifications(platformId ? Number(platformId) : undefined, month);
  }

  @Post('trigger-cross-period')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  triggerCrossPeriod(
    @Body() dto: { platformId: number; month: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.triggerCrossPeriodVerification(dto.platformId, dto.month, user);
  }

  @Put('reconciliations/:platformId')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveReconciliation(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @Body() dto: { revenue?: number; refund?: number; adjustReason?: string; adjustLog?: any },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.saveReconciliation(platformId, month || currentMonth(), dto, user);
  }

  @Delete('reconciliations/:platformId')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  removeReconciliation(
    @Param('platformId', ParseIntPipe) platformId: number,
    @Query('month') month: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.summaryService.removeReconciliation(platformId, month || currentMonth(), user);
  }

  @Get('trend')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  trend(
    @Query('start') start: string,
    @Query('end') end: string,
    @Query('platformId') platformId?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const endMonth = end || currentMonth();
    const startMonth = start || this.subtractMonths(endMonth, 5);
    const platformIds = platformId ? [Number(platformId)] : user?.platformIds ?? [];
    return this.summaryService.trend(platformIds, startMonth, endMonth, user!);
  }

  // ---------- 月度关账（第十六轮 §7） ----------
  @Get('month-status')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  monthStatus(@Query('month') month: string) {
    return this.summaryService.listMonthStatus(month || currentMonth());
  }

  @Post('month-status/close')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  closeMonth(@Body() dto: { month: string; platformId: number }, @CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.closeMonth(dto.month || currentMonth(), dto.platformId ?? 0, user);
  }

  @Post('month-status/reopen')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  reopenMonth(@Body() dto: { month: string; platformId: number }) {
    return this.summaryService.reopenMonth(dto.month || currentMonth(), dto.platformId ?? 0);
  }

  private subtractMonths(month: string, delta: number): string {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 - delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}

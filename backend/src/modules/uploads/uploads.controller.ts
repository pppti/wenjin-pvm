import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { UploadsService } from './uploads.service';
import { UploadDto } from './dto/upload.dto';
import { ConfirmUploadDto } from './dto/confirm-upload.dto';
import { QueryUploadDto } from './dto/query-upload.dto';
import { ManualExpenseDto } from './dto/manual-expense.dto';
import { ManualExpenseBatchDto } from './dto/manual-batch.dto';
import { SaveTemplateDto } from './dto/save-template.dto';
import { SaveRuleDto } from './dto/save-rule.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.uploadsService.upload(file, dto, user);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  list(@Query() query: QueryUploadDto, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.list(query, user);
  }

  @Get('unclassified')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  unclassified(@Query('month') month?: string) {
    return this.uploadsService.unclassified(month);
  }

  @Get('anomalies')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  anomalies() {
    return this.uploadsService.listAnomalies();
  }

  @Post('anomalies/resolve')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  resolveAnomaly(@Body() dto: { platformId?: number | null; sku: string; include: boolean }) {
    return this.uploadsService.resolveAnomaly(dto);
  }

  @Get('cloud-pending')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  cloudPending() {
    return this.uploadsService.listCloudPending();
  }

  @Post('cloud-pending/resolve')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  resolveCloudPending(
    @Body() dto: { batchId?: number | null; logisticsNo?: string | null; platformOrderNo?: string | null; platformId?: number | null; public?: boolean },
  ) {
    return this.uploadsService.resolveCloudPending(dto);
  }

  @Get('logistics-bills')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  logisticsBills(@Query('month') month?: string) {
    return this.uploadsService.listLogisticsBills(month);
  }

  @Get('logistics-bills/:id/intercept')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  intercept(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.getInterceptAllocation(id);
  }

  @Post('logistics-bills/:id/intercept')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveIntercept(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: { method: 'even' | 'manual' | 'public'; allocations?: Array<{ platformId: number; amount: number }> },
  ) {
    return this.uploadsService.saveInterceptAllocation(id, dto);
  }

  @Post('classify')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  classify(@Body() dto: { flowId: number; category: string; saveRule?: boolean }) {
    return this.uploadsService.reclassifyFlow(dto.flowId, dto.category, dto.saveRule);
  }

  @Get('reconciliation')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  reconciliation(@Query('platformId') platformId: string, @Query('month') month: string) {
    return this.uploadsService.reconciliation(Number(platformId), month);
  }

  @Get('flows')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  flows(@Query('platformId') platformId: string, @Query('month') month: string) {
    return this.uploadsService.listFlows(Number(platformId), month);
  }

  @Get('douyin-insurance')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  douyinInsurance(@Query('month') month: string) {
    return this.uploadsService.listDouyinInsurance(month);
  }

  @Delete('flows/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  removeFlow(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.removeFlow(id);
  }

  @Get('recharges')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  recharges(@Query('month') month?: string) {
    return this.uploadsService.listRecharges(month);
  }

  @Put('flows/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  editFlow(@Param('id', ParseIntPipe) id: number, @Body() dto: { month?: string; amount?: number; note?: string }, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.editFlow(id, dto, user);
  }

  @Post('flows/:id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidFlow(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.voidFlow(id, user);
  }

  @Post('flows/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverFlow(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.recoverFlow(id, user);
  }

  @Post('match')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  match(@Query('platformId') platformId: string, @Query('month') month: string) {
    return this.uploadsService.runOrderMatching(Number(platformId), month);
  }

  @Post('confirm')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  confirm(@Body() dto: ConfirmUploadDto, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.confirm(dto, user);
  }

  @Post('manual')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  manual(@Body() dto: ManualExpenseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.manualExpense(dto, user);
  }

  @Post('manual/batch')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  manualBatch(@Body() dto: ManualExpenseBatchDto, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.manualExpenseBatch(dto, user);
  }

  @Get('sku-ad-costs')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  skuAdCosts(@Query('month') month?: string) {
    return this.uploadsService.listSkuAdCosts(month);
  }

  @Post('sku-ad-import/preview')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  skuAdImportPreview(@UploadedFile() file: Express.Multer.File, @Body('month') month: string) {
    return this.uploadsService.previewSkuAdCosts(file, month);
  }

  @Post('sku-ad-import')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  skuAdImport(
    @UploadedFile() file: Express.Multer.File,
    @Body('month') month: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.uploadsService.importSkuAdCosts(file, user, month);
  }

  @Post('sku-ad-cost')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveSkuAdCost(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.saveSkuAdCost(dto, user);
  }

  @Delete('sku-ad-costs/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  removeSkuAdCost(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.removeSkuAdCost(id, user);
  }

  @Post('sku-ad-costs/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverSkuAdCost(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.recoverSkuAdCost(id, user);
  }

  @Post('sku-ad-costs/map-by-name')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  mapPendingAdByName() {
    return this.uploadsService.mapPendingAdByName();
  }

  @Put('sku-ad-costs/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  resolveSkuAdCost(@Param('id', ParseIntPipe) id: number, @Body() dto: { productId?: number | null; skuId?: number | null; status?: string }, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.resolveSkuAdCost(id, dto, user);
  }

  @Post('sku-ad-costs/:id/correction')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  createSkuAdCorrection(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.createSkuAdCorrection({ ...dto, skuAdCostId: id }, user);
  }

  @Get('sku-ad-corrections')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  skuAdCorrections(@Query('month') month?: string) {
    return this.uploadsService.listSkuAdCorrections(month);
  }

  @Delete('sku-ad-corrections/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteSkuAdCorrection(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.deleteSkuAdCorrection(id);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.uploadDetail(id);
  }

  @Get(':id/resume')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  resume(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.resumeUpload(id);
  }

  @Post(':id/reclassify')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  reclassify(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: { platformId?: number | null; month?: string; recordType?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.uploadsService.reclassifyUpload(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.remove(id);
  }

  @Post(':id/revoke')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  revoke(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.revoke(id);
  }

  @Post(':id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidBatch(@Param('id', ParseIntPipe) id: number, @Body() dto: { reason?: string }, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.voidBatch(id, dto?.reason, user);
  }

  @Post(':id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverBatch(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.recoverBatch(id);
  }
}

@Controller('upload-templates')
export class UploadTemplatesController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  list(@Query('platformId') platformId?: string) {
    return this.uploadsService.listTemplates(platformId ? Number(platformId) : undefined);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  save(@Body() dto: SaveTemplateDto, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.saveTemplate(dto, user);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.removeTemplate(id);
  }
}

@Controller('expense-rules')
export class ExpenseRulesController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  list() {
    return this.uploadsService.listExpenseRules();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  save(@Body() dto: SaveRuleDto, @CurrentUser() user: AuthenticatedUser) {
    return this.uploadsService.saveExpenseRule(dto.category, dto.keyword, dto.platformId, user);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.removeExpenseRule(id);
  }
}

@Controller('finance-categories')
export class FinanceCategoriesController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  list() {
    return this.uploadsService.listFinanceCategories();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  save(@Body() dto: CreateCategoryDto) {
    return this.uploadsService.saveFinanceCategory(dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.uploadsService.removeFinanceCategory(id);
  }
}

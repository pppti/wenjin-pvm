import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ShortCycleService } from './short-cycle.service';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('short-cycle')
export class ShortCycleController {
  constructor(private readonly shortCycleService: ShortCycleService) {}

  @Get('report')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  report(@Query('start') start: string, @Query('end') end: string, @Query('platformId') platformId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.report(start, end, user, platformId ? Number(platformId) : undefined);
  }

  @Get('sku-analysis')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  skuAnalysis(
    @Query('start') start: string,
    @Query('end') end: string,
    @Query('platformId') platformId: string,
    @Query('productId') productId: string,
    @Query('onlyUnmapped') onlyUnmapped: string,
  ) {
    return this.shortCycleService.skuAnalysis(
      start, end,
      platformId ? Number(platformId) : undefined,
      productId !== undefined && productId !== '' ? Number(productId) : undefined,
      onlyUnmapped === 'true',
    );
  }

  @Get('trend')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  trend(@Query('productId') productId: string, @Query('end') end: string, @Query('periods') periods: string, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.trend(Number(productId), end, periods ? Number(periods) : 6, user);
  }

  @Get('status')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  status(@Query('start') start: string, @Query('end') end: string, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.status(start, end, user);
  }

  @Get('uploads')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  uploads(@Query('start') start: string, @Query('end') end: string) {
    return this.shortCycleService.listUploads(start, end);
  }

  @Post('uploads/:id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidUpload(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.voidUpload(id);
  }

  @Post('uploads/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverUpload(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.recoverUpload(id);
  }

  @Post('uploads/:id/reparse')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  reparseUpload(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.reparseUpload(id, user);
  }

  @Get('ad-costs')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  adCosts(@Query('start') start: string, @Query('end') end: string, @Query('platformId') platformId?: string) {
    return this.shortCycleService.listAdCosts(start, end, platformId ? Number(platformId) : undefined);
  }

  @Get('orders')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  orders(@Query('start') start: string, @Query('end') end: string, @Query('platformId') platformId?: string, @Query('productId') productId?: string) {
    return this.shortCycleService.listOrders(start, end, platformId ? Number(platformId) : undefined, productId !== undefined && productId !== '' ? Number(productId) : undefined);
  }

  @Put('orders/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  editOrder(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.editOrder(id, dto, user);
  }

  @Post('orders/:id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidOrder(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.voidOrder(id, user);
  }

  @Post('orders/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverOrder(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.recoverOrder(id, user);
  }

  @Post('clear')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  clearData(@Body() dto: { start: string; end: string }, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.clearData(dto.start, dto.end, user);
  }

  @Delete('ad-cost/:id/delete')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteAd(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.deleteAd(id, user);
  }

  @Get('no-ad')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  noAds(@Query('start') start: string, @Query('end') end: string) {
    return this.shortCycleService.listNoAds(start, end);
  }

  @Post('upload-orders')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadOrders(
    @UploadedFile() file: Express.Multer.File,
    @Body('start') start: string,
    @Body('end') end: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.shortCycleService.uploadOrders(file, start, end, user);
  }

  @Post('upload-ad/preview')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  previewAd(
    @UploadedFile() file: Express.Multer.File,
    @Body('start') start: string,
    @Body('end') end: string,
    @Body('platformId') platformId: string,
    @Body('kind') kind: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.shortCycleService.previewAd(file, start, end, Number(platformId), (kind === 'cumulative' ? 'cumulative' : 'interval'), user);
  }

  @Post('upload-ad')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadAd(
    @UploadedFile() file: Express.Multer.File,
    @Body('start') start: string,
    @Body('end') end: string,
    @Body('platformId') platformId: string,
    @Body('kind') kind: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.shortCycleService.uploadAd(file, start, end, Number(platformId), (kind === 'cumulative' ? 'cumulative' : 'interval'), user);
  }

  @Post('ad-cost')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveAdManual(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.saveAdManual(dto, user);
  }

  @Delete('ad-cost/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidAd(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.voidAd(id, user);
  }

  @Post('ad-cost/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverAd(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.recoverAd(id, user);
  }

  @Put('ad-cost/:id/map')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  mapAd(@Param('id', ParseIntPipe) id: number, @Body() dto: { productId: number | null }, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.mapAd(id, dto.productId, user);
  }

  @Post('ad-cost/:id/correction')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveAdCorrection(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.saveAdCorrection({ ...dto, adCostId: id }, user);
  }

  @Get('ad-corrections')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  adCorrections(@Query('start') start: string, @Query('end') end: string) {
    return this.shortCycleService.listAdCorrections(start, end);
  }

  @Delete('ad-corrections/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteAdCorrection(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.deleteAdCorrection(id);
  }

  @Post('no-ad')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  confirmNoAd(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.confirmNoAd(dto, user);
  }

  @Delete('no-ad/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  revokeNoAd(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.revokeNoAd(id);
  }

  // ---------- 物流费 ----------
  @Post('upload-logistics')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadLogistics(@UploadedFile() file: Express.Multer.File, @Body('start') start: string, @Body('end') end: string, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.uploadLogistics(file, start, end, user);
  }

  @Post('logistics')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveLogisticsManual(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.shortCycleService.saveLogisticsManual(dto, user);
  }

  @Get('logistics')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  listLogistics(@Query('start') start: string, @Query('end') end: string) {
    return this.shortCycleService.listLogistics(start, end);
  }

  @Post('logistics/:id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidLogistics(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.voidLogistics(id);
  }

  @Post('logistics/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverLogistics(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.recoverLogistics(id);
  }

  @Delete('logistics/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteLogistics(@Param('id', ParseIntPipe) id: number) {
    return this.shortCycleService.deleteLogistics(id);
  }
}

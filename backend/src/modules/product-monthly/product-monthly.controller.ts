import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ProductMonthlyService } from './product-monthly.service';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('product-monthly')
export class ProductMonthlyController {
  constructor(private readonly service: ProductMonthlyService) {}

  // 上传：聚水潭订单 / 平台投流报表
  @Post('upload-orders')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadOrders(@UploadedFile() file: Express.Multer.File, @Body('month') month: string, @Body('note') note: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.uploadOrders(file, month, note, user);
  }

  @Post('upload-ad')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadAd(@UploadedFile() file: Express.Multer.File, @Body('month') month: string, @Body('platformId') platformId: string, @Body('note') note: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.uploadAd(file, month, Number(platformId), note, user);
  }

  @Post('no-ad')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  confirmNoAd(@Body() dto: { month: string; platformId: number }, @CurrentUser() user: AuthenticatedUser) {
    return this.service.confirmNoAd(dto.month, dto.platformId, user);
  }

  @Delete('no-ad')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  revokeNoAd(@Query('month') month: string, @Query('platformId') platformId: string) {
    return this.service.revokeNoAd(month, Number(platformId));
  }

  @Get('batches')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  batches(@Query('month') month: string) {
    return this.service.listBatches(month);
  }

  @Delete('clear')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  clearMonth(@Query('month') month: string) {
    return this.service.clearMonth(month);
  }

  // 结果：月份 → 平台 → 标准产品
  @Get('results')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  results(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.results(month, user);
  }

  @Get('trend')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  trend(@Query('start') start: string, @Query('end') end: string, @Query('productId') productId?: string) {
    return this.service.trend(start, end, productId !== undefined && productId !== '' ? Number(productId) : undefined);
  }

  // 订单明细下钻
  @Get('orders')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  orders(@Query('month') month: string, @Query('platformId') platformId?: string, @Query('productId') productId?: string, @Query('voided') voided?: string) {
    return this.service.listOrders(month, platformId ? Number(platformId) : undefined, productId !== undefined && productId !== '' ? Number(productId) : undefined, voided === '1' ? 1 : 0);
  }

  @Put('orders/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  editOrder(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.service.editOrder(id, dto, user);
  }

  @Post('orders/batch')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  batchOrders(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.service.batchOrders(dto, user);
  }

  @Post('orders/:id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidOrder(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.service.voidOrder(id, user);
  }

  @Post('orders/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverOrder(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthenticatedUser) {
    return this.service.recoverOrder(id, user);
  }

  @Delete('orders/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteOrder(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteOrder(id);
  }

  // 投流：明细 / 修改 / 作废 / 恢复
  @Get('ad-costs')
  @RequirePermissions(PERMISSIONS.UPLOAD_VIEW)
  adCosts(@Query('month') month: string, @Query('platformId') platformId?: string) {
    return this.service.listAdCosts(month, platformId ? Number(platformId) : undefined);
  }

  @Put('ad-costs/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  editAdCost(@Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.service.editAdCost(id, dto);
  }

  @Post('ad-costs/:id/void')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  voidAdCost(@Param('id', ParseIntPipe) id: number) {
    return this.service.voidAdCost(id);
  }

  @Post('ad-costs/:id/recover')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  recoverAdCost(@Param('id', ParseIntPipe) id: number) {
    return this.service.recoverAdCost(id);
  }

  @Delete('ad-costs/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteAdCost(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteAdCost(id);
  }

  // 映射
  @Get('mappings')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  mappings() {
    return this.service.listMappings();
  }

  @Post('mappings')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  saveMapping(@Body() dto: any, @CurrentUser() user: AuthenticatedUser) {
    return this.service.saveMapping(dto, user);
  }

  @Delete('mappings/:id')
  @RequirePermissions(PERMISSIONS.UPLOAD_CREATE)
  deleteMapping(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteMapping(id);
  }
}

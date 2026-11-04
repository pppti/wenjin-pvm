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
} from '@nestjs/common';
import { SimulationService } from './simulation.service';
import { CreateProductDto, SaveSkuDto, SaveSkuPriceDto, UpdateProductDto } from './dto/product.dto';
import { SaveProductStandardDto } from './dto/product-standard.dto';
import { CreateRuleDto, UpdateRuleDto } from './dto/rule.dto';
import { CalcSimulationDto } from './dto/calc-simulation.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('products')
export class ProductsController {
  constructor(private readonly service: SimulationService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  list(@Query('platformId') platformId?: string) {
    return this.service.listProducts(platformId ? Number(platformId) : undefined);
  }

  @Get('model')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  model(@Query('viewDate') viewDate?: string) {
    return this.service.productModel(viewDate);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  create(@Body() dto: CreateProductDto) {
    return this.service.createProduct(dto);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProductDto) {
    return this.service.updateProduct(id, dto);
  }

  @Put(':id/skus')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  saveSpec(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveSkuDto) {
    return this.service.saveSpec(id, dto);
  }

  @Post(':id/merge')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  merge(@Param('id', ParseIntPipe) id: number, @Body() dto: { targetProductId: number }) {
    return this.service.mergeProducts(id, dto.targetProductId);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.removeProduct(id);
  }
}

@Controller('product-skus')
export class ProductSkusController {
  constructor(private readonly service: SimulationService) {}

  @Put(':id/standard')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  saveStandard(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveProductStandardDto) {
    return this.service.saveProductStandard(id, dto);
  }

  @Put(':id/price')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  savePrice(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveSkuPriceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.saveSpecPrice(id, dto, user);
  }

  @Get(':id/prices')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  prices(@Param('id', ParseIntPipe) id: number) {
    return this.service.listSkuPrices(id);
  }

  @Delete(':id/price/:versionId')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  removePrice(@Param('id', ParseIntPipe) id: number, @Param('versionId', ParseIntPipe) versionId: number) {
    return this.service.removeSkuPrice(versionId);
  }

  @Put(':id/status')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  setStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: { status: number }) {
    return this.service.setSpecStatus(id, dto.status);
  }

  @Put(':id/move')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  move(@Param('id', ParseIntPipe) id: number, @Body() dto: { targetProductId: number }) {
    return this.service.moveSpec(id, dto.targetProductId);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.removeSpec(id);
  }
}

@Controller('sku-aliases')
export class SkuAliasesController {
  constructor(private readonly service: SimulationService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  list() {
    return this.service.listSkuAliases();
  }

  @Get('unmapped')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  unmapped() {
    return this.service.listUnmappedSkus();
  }

  @Get('unmapped-products')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  unmappedProducts() {
    return this.service.listUnmappedProducts();
  }

  @Get('douyin-diagnosis')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  douyinDiagnosis() {
    return this.service.douyinDiagnosis();
  }

  @Post('product')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  saveProduct(@Body() dto: { platformId?: number | null; productName: string; productId: number }) {
    return this.service.saveProductAlias(dto);
  }

  @Get('suggest')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  suggest() {
    return this.service.suggestSkuAliases();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  save(@Body() dto: { platformId?: number | null; platformSku: string; skuId: number }) {
    return this.service.saveSkuAlias(dto);
  }

  @Post('ignore')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  ignore(@Body() dto: { platformId?: number | null; platformSku: string; reason?: string }) {
    return this.service.ignoreSku(dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.removeSkuAlias(id);
  }
}

@Controller('simulation-rules')
export class SimulationRulesController {
  constructor(private readonly service: SimulationService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  list() {
    return this.service.listRules();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  create(@Body() dto: CreateRuleDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createRule(dto, user);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRuleDto) {
    return this.service.updateRule(id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.removeRule(id);
  }
}

@Controller('simulation')
export class SimulationController {
  constructor(private readonly service: SimulationService) {}

  @Get('fee-templates')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  feeTemplates(@Query('platformId') platformId?: string) {
    return this.service.listFeeTemplates(platformId ? Number(platformId) : undefined);
  }

  @Post('fee-templates')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  saveFeeTemplate(@Body() dto: any) {
    return this.service.saveFeeTemplate(dto);
  }

  @Delete('fee-templates/:id')
  @RequirePermissions(PERMISSIONS.SIMULATION_MANAGE)
  removeFeeTemplate(@Param('id', ParseIntPipe) id: number) {
    return this.service.removeFeeTemplate(id);
  }

  @Get('fee-templates/effective')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  effectiveFeeTemplates(@Query('platformId') platformId: string, @Query('date') date?: string) {
    return this.service.effectiveFeeTemplates(Number(platformId), date);
  }

  @Post('calc')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  calc(@Body() dto: CalcSimulationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.calc(dto, user);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  list() {
    return this.service.listSimulations();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.SIMULATION_VIEW)
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.service.detailSimulation(id);
  }
}

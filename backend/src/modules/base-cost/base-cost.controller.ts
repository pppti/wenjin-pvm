import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { BaseCostService } from './base-cost.service';
import { CreateBaseCostDto } from './dto/create-base-cost.dto';
import { UpdateBaseCostDto } from './dto/update-base-cost.dto';
import { QueryBaseCostDto } from './dto/query-base-cost.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('base-costs')
export class BaseCostController {
  constructor(private readonly baseCostService: BaseCostService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.COST_VIEW)
  list(@Query() query: QueryBaseCostDto, @CurrentUser() user: AuthenticatedUser) {
    return this.baseCostService.list(query, user);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.COST_MANAGE)
  create(@Body() dto: CreateBaseCostDto, @CurrentUser() user: AuthenticatedUser) {
    return this.baseCostService.create(dto, user);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.COST_MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBaseCostDto) {
    return this.baseCostService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.COST_MANAGE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.baseCostService.remove(id);
  }
}

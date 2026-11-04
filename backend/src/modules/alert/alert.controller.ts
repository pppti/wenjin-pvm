import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { AlertService } from './alert.service';
import { SummaryService } from '../summary/summary.service';
import { UpdateConfigsDto, SuggestConfigsDto } from './dto/update-configs.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Controller('alert')
export class AlertController {
  constructor(
    private readonly alertService: AlertService,
    private readonly summaryService: SummaryService,
  ) {}

  @Get('configs')
  @RequirePermissions(PERMISSIONS.ALERT_VIEW)
  configs() {
    return this.alertService.listConfigs();
  }

  @Put('configs')
  @RequirePermissions(PERMISSIONS.ALERT_MANAGE)
  updateConfigs(@Body() dto: UpdateConfigsDto) {
    return this.alertService.updateConfigs(dto);
  }

  @Get('suggest')
  @RequirePermissions(PERMISSIONS.ALERT_MANAGE)
  suggest(@Query() dto: SuggestConfigsDto, @CurrentUser() user: AuthenticatedUser) {
    const d = new Date();
    const current = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return this.alertService.suggestConfigs(current, dto, user);
  }

  @Get('status')
  @RequirePermissions(PERMISSIONS.ALERT_VIEW)
  status(@Query('month') month: string, @CurrentUser() user: AuthenticatedUser) {
    const d = new Date();
    const current = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return this.summaryService.alertStatus(month || current, user);
  }
}

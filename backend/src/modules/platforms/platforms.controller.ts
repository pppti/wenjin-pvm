import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { PlatformsService } from './platforms.service';
import { UpdatePlatformDto } from './dto/update-platform.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions.constant';

@Controller('platforms')
export class PlatformsController {
  constructor(private readonly platformsService: PlatformsService) {}

  @Get()
  list() {
    return this.platformsService.list();
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.PLATFORM_MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePlatformDto) {
    return this.platformsService.update(id, dto);
  }
}

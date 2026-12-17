import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@veltro/shared';
import { CurrentUser, Roles } from '../../common/auth/decorators';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto';

@ApiTags('Configuración')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Roles(Role.ADMIN)
  @Patch()
  update(@Body() dto: UpdateSettingsDto, @CurrentUser('id') actorId: string) {
    return this.settings.update(dto, actorId);
  }
}

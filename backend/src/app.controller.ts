import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './common/auth/decorators';

@ApiTags('Sistema')
@Controller()
export class AppController {
  @Public()
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'veltro-pos-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    };
  }
}

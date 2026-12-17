import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators';
import { CashService } from './cash.service';
import { CashMovementDto, CloseCashDto, OpenCashDto, QueryCashSessionsDto } from './dto';

@ApiTags('Caja')
@ApiBearerAuth()
@Controller('cash')
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get('current')
  current(@CurrentUser('id') userId: string) {
    return this.cash.current(userId);
  }

  @Post('open')
  open(@CurrentUser('id') userId: string, @Body() dto: OpenCashDto) {
    return this.cash.open(userId, dto);
  }

  @Post('close')
  @HttpCode(200)
  close(@CurrentUser('id') userId: string, @Body() dto: CloseCashDto) {
    return this.cash.close(userId, dto);
  }

  @Post('movements')
  addMovement(@CurrentUser('id') userId: string, @Body() dto: CashMovementDto) {
    return this.cash.addMovement(userId, dto);
  }

  @Get('sessions')
  findAll(@Query() query: QueryCashSessionsDto) {
    return this.cash.findAll(query);
  }

  @Get('sessions/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cash.findOne(id);
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Role } from '@veltro/shared';
import { CurrentUser, Roles } from '../../common/auth/decorators';
import { SalesService } from './sales.service';
import { CreateSaleDto, QuerySalesDto } from './dto';

@ApiTags('Ventas')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  findAll(@Query() query: QuerySalesDto) {
    return this.sales.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.sales.findOne(id);
  }

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Clave única para evitar ventas duplicadas por reintentos.',
  })
  create(
    @Body() dto: CreateSaleDto,
    @CurrentUser('id') userId: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && (idempotencyKey.length < 8 || idempotencyKey.length > 128)) {
      throw new BadRequestException('Idempotency-Key debe tener entre 8 y 128 caracteres');
    }
    return this.sales.create(dto, userId, idempotencyKey);
  }

  @Roles(Role.ADMIN)
  @Post(':id/void')
  void(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.sales.void(id, adminId);
  }
}

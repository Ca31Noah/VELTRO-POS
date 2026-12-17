import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@veltro/shared';
import { CurrentUser, Roles } from '../../common/auth/decorators';
import { InventoryService } from './inventory.service';
import {
  CreateMovementDto,
  CreateWarehouseDto,
  QueryMovementsDto,
  QueryStockDto,
  UpdateWarehouseDto,
} from './dto';

@ApiTags('Inventario')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('warehouses')
  listWarehouses() {
    return this.inventory.listWarehouses();
  }

  @Roles(Role.ADMIN)
  @Post('warehouses')
  createWarehouse(@Body() dto: CreateWarehouseDto) {
    return this.inventory.createWarehouse(dto);
  }

  @Roles(Role.ADMIN)
  @Patch('warehouses/:id')
  updateWarehouse(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateWarehouseDto) {
    return this.inventory.updateWarehouse(id, dto);
  }

  @Get('stock')
  listStock(@Query() query: QueryStockDto) {
    return this.inventory.listStock(query);
  }

  @Get('low-stock')
  lowStock() {
    return this.inventory.lowStock();
  }

  @Get('movements')
  listMovements(@Query() query: QueryMovementsDto) {
    return this.inventory.listMovements(query);
  }

  @Roles(Role.ADMIN)
  @Post('movements')
  createMovement(@Body() dto: CreateMovementDto, @CurrentUser('id') userId: string) {
    return this.inventory.createMovement(dto, userId);
  }
}

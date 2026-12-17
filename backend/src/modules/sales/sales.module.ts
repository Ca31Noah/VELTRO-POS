import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { SriModule } from '../sri/sri.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [InventoryModule, SriModule],
  controllers: [SalesController],
  providers: [SalesService],
})
export class SalesModule {}

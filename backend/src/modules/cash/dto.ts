import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
} from 'class-validator';
import { CashMovementType, CashStatus } from '@veltro/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class OpenCashDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  openingAmount: number;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CloseCashDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  closingAmount: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CashMovementDto {
  @IsIn([CashMovementType.IN, CashMovementType.OUT, CashMovementType.EXPENSE])
  type: CashMovementType;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsString()
  @MinLength(1)
  description: string;
}

export class QueryCashSessionsDto extends PaginationDto {
  @IsOptional()
  @IsEnum(CashStatus)
  status?: CashStatus;
}

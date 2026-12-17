import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { IdentificationType } from '@veltro/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class CreateCustomerDto {
  @IsOptional()
  @IsEnum(IdentificationType)
  identificationType?: IdentificationType;

  /** Cédula (10), RUC (13) o pasaporte. Obligatoria salvo consumidor final. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  identification?: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

export class QueryCustomersDto extends PaginationDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  active?: boolean;
}

import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  businessName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  tradeName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ruc?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  defaultTaxRate?: number;

  @IsOptional()
  @IsIn(['TEST', 'PRODUCTION'])
  sriEnvironment?: 'TEST' | 'PRODUCTION';

  @IsOptional()
  @IsString()
  @Matches(/^\d{3}$/)
  establishmentCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{3}$/)
  emissionPointCode?: string;

  @IsOptional()
  @IsBoolean()
  sriAccountingRequired?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(13)
  sriContributorSpecial?: string;
}

import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { SriStatus } from '@prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class UploadCertificateDto {
  @IsString()
  @MinLength(100)
  p12Base64: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password: string;
}

export class QuerySriInvoicesDto extends PaginationDto {
  @IsOptional()
  @IsEnum(SriStatus)
  status?: SriStatus;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}

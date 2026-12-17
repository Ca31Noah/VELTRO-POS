import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Role } from '@veltro/shared';
import { CurrentUser, Roles } from '../../common/auth/decorators';
import { SriService } from './sri.service';
import { SriCertificateService } from './certificate.service';
import { QuerySriInvoicesDto, UploadCertificateDto } from './dto';

@ApiTags('Facturación SRI')
@ApiBearerAuth()
@Controller('sri')
export class SriController {
  constructor(
    private readonly sri: SriService,
    private readonly certificates: SriCertificateService,
  ) {}

  @Get('status')
  status() {
    return this.sri.status();
  }

  @Roles(Role.ADMIN)
  @Post('certificate')
  uploadCertificate(
    @Body() dto: UploadCertificateDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.certificates.save(dto.p12Base64, dto.password, actorId);
  }

  @Roles(Role.ADMIN)
  @Delete('certificate')
  async removeCertificate(@CurrentUser('id') actorId: string) {
    await this.certificates.remove(actorId);
    return { ok: true };
  }

  @Get('invoices')
  list(@Query() query: QuerySriInvoicesDto) {
    return this.sri.list(query);
  }

  @Get('invoices/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.sri.get(id);
  }

  @Get('invoices/:id/xml')
  getXml(@Param('id', ParseUUIDPipe) id: string) {
    return this.sri.getXml(id);
  }

  @Get('invoices/:id/ride')
  async ride(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const pdf = await this.sri.ride(id);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="ride-${id}.pdf"`,
    });
    return new StreamableFile(pdf);
  }

  @Post('invoices/:id/emit')
  emit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.sri.emit(id, actorId);
  }

  @Post('invoices/:id/retry')
  retry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.sri.retry(id, actorId);
  }

  @Post('sales/:saleId')
  queue(@Param('saleId', ParseUUIDPipe) saleId: string, @CurrentUser('id') actorId: string) {
    return this.sri.queueForSale(saleId, actorId);
  }
}

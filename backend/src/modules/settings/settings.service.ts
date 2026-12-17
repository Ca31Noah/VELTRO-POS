import { Injectable } from '@nestjs/common';
import type { BusinessSettings } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import type { UpdateSettingsDto } from './dto';

function toSettingsDto(settings: BusinessSettings) {
  return {
    ...settings,
    defaultTaxRate: Number(settings.defaultTaxRate),
  };
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get() {
    const settings = await this.prisma.businessSettings.upsert({
      where: { id: 'main' },
      update: {},
      create: { id: 'main' },
    });
    return toSettingsDto(settings);
  }

  async update(dto: UpdateSettingsDto, actorId: string) {
    const settings = await this.prisma.businessSettings.upsert({
      where: { id: 'main' },
      update: {
        businessName: dto.businessName?.trim(),
        tradeName: dto.tradeName?.trim(),
        ruc: dto.ruc?.trim(),
        address: dto.address?.trim(),
        phone: dto.phone?.trim(),
        email: dto.email?.trim().toLowerCase(),
        logoUrl: dto.logoUrl?.trim(),
        defaultTaxRate: dto.defaultTaxRate,
        sriEnvironment: dto.sriEnvironment,
        establishmentCode: dto.establishmentCode,
        emissionPointCode: dto.emissionPointCode,
        sriAccountingRequired: dto.sriAccountingRequired,
        sriContributorSpecial: dto.sriContributorSpecial?.trim(),
      },
      create: {
        id: 'main',
        businessName: dto.businessName?.trim() ?? 'Mi negocio',
        tradeName: dto.tradeName?.trim(),
        ruc: dto.ruc?.trim() ?? '',
        address: dto.address?.trim() ?? '',
        phone: dto.phone?.trim(),
        email: dto.email?.trim().toLowerCase(),
        logoUrl: dto.logoUrl?.trim(),
        defaultTaxRate: dto.defaultTaxRate ?? 15,
        sriEnvironment: dto.sriEnvironment ?? 'TEST',
        establishmentCode: dto.establishmentCode ?? '001',
        emissionPointCode: dto.emissionPointCode ?? '001',
        sriAccountingRequired: dto.sriAccountingRequired ?? false,
        sriContributorSpecial: dto.sriContributorSpecial?.trim(),
      },
    });

    await this.audit.log({
      userId: actorId,
      action: 'SETTINGS_UPDATED',
      entity: 'BusinessSettings',
      entityId: settings.id,
      meta: { fields: Object.keys(dto) },
    });

    return toSettingsDto(settings);
  }
}

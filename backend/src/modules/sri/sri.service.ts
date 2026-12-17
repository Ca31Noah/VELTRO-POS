import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SriStatus } from '@prisma/client';
import type { BusinessSettings } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import { buildAccessKey, type SriEnvironment } from './access-key';
import { buildInvoiceXml, type BuyerIdentificationType, type InvoiceXmlInput } from './invoice-xml';
import { signInvoiceXml } from './xml-signer';
import { SriCertificateService } from './certificate.service';
import { SriClient, type SriMessage } from './sri-client';
import type { QuerySriInvoicesDto } from './dto';

const invoiceInclude = {
  sale: { include: { items: true, customer: true } },
} satisfies Prisma.SriInvoiceInclude;

type InvoiceWithSale = Prisma.SriInvoiceGetPayload<{ include: typeof invoiceInclude }>;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round6(value: number): number {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messagesToText(messages: SriMessage[]): string {
  const text = messages
    .map((item) =>
      [item.identifier ? `[${item.identifier}]` : '', item.message ?? '', item.additionalInfo ?? '']
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean)
    .join(' | ');
  return text || 'El SRI no autorizó el comprobante';
}

function toDto(invoice: InvoiceWithSale) {
  return {
    id: invoice.id,
    saleId: invoice.saleId,
    accessKey: invoice.accessKey,
    status: invoice.status,
    environment: invoice.environment,
    establishment: invoice.establishment,
    emissionPoint: invoice.emissionPoint,
    sequential: invoice.sequential,
    authorizationNumber: invoice.authorizationNumber,
    authorizedAt: invoice.authorizedAt,
    errorCode: invoice.errorCode,
    errorMessage: invoice.errorMessage,
    attempts: invoice.attempts,
    lastAttemptAt: invoice.lastAttemptAt,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
    hasXml: Boolean(invoice.xmlSigned ?? invoice.xmlUnsigned),
    sale: {
      id: invoice.sale.id,
      number: invoice.sale.number,
      total: Number(invoice.sale.total),
      createdAt: invoice.sale.createdAt,
      customer: invoice.sale.customer
        ? {
            id: invoice.sale.customer.id,
            name: invoice.sale.customer.name,
            identification: invoice.sale.customer.identification,
          }
        : null,
    },
  };
}

@Injectable()
export class SriService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly certificates: SriCertificateService,
    private readonly client: SriClient,
    private readonly audit: AuditService,
  ) {}

  private async getSettings() {
    return this.prisma.businessSettings.upsert({
      where: { id: 'main' },
      update: {},
      create: { id: 'main' },
    });
  }

  private environment(settings: { sriEnvironment: string }): SriEnvironment {
    return settings.sriEnvironment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';
  }

  async status() {
    const [settings, certificate] = await Promise.all([
      this.getSettings(),
      this.certificates.status(),
    ]);
    return {
      environment: this.environment(settings),
      rucConfigured: /^\d{13}$/.test(settings.ruc),
      ruc: settings.ruc,
      legalName: settings.businessName,
      establishment: settings.establishmentCode,
      emissionPoint: settings.emissionPointCode,
      certificate,
    };
  }

  /** Crea el comprobante SRI de una venta (una sola vez por venta). */
  async queueForSale(saleId: string, actorId?: string) {
    const existing = await this.prisma.sriInvoice.findUnique({ where: { saleId } });
    if (existing) return existing;

    const sale = await this.prisma.sale.findUnique({ where: { id: saleId } });
    if (!sale) throw new NotFoundException('Venta no encontrada');

    const settings = await this.getSettings();
    if (!/^\d{13}$/.test(settings.ruc)) {
      throw new BadRequestException('Configure un RUC de 13 dígitos en Configuración antes de facturar');
    }
    const environment = this.environment(settings);
    const establishment = settings.establishmentCode;
    const emissionPoint = settings.emissionPointCode;

    const sequence = await this.prisma.documentSequence.upsert({
      where: { key: `SRI_FACTURA_${establishment}${emissionPoint}` },
      update: { value: { increment: 1 } },
      create: { key: `SRI_FACTURA_${establishment}${emissionPoint}`, value: 1 },
    });
    const sequential = String(sequence.value).padStart(9, '0');
    const numericCode = String(randomInt(0, 100_000_000)).padStart(8, '0');
    const accessKey = buildAccessKey({
      issueDate: sale.createdAt,
      documentType: '01',
      ruc: settings.ruc,
      environment,
      establishment,
      emissionPoint,
      sequential,
      numericCode,
    });

    try {
      const created = await this.prisma.sriInvoice.create({
        data: {
          saleId,
          accessKey,
          environment,
          establishment,
          emissionPoint,
          sequential,
        },
      });
      await this.audit.log({
        userId: actorId,
        action: 'SRI_INVOICE_QUEUED',
        entity: 'SriInvoice',
        entityId: created.id,
        meta: { saleId, accessKey },
      });
      return created;
    } catch (error) {
      // Carrera con otra solicitud para la misma venta: devolvemos la existente.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const found = await this.prisma.sriInvoice.findUnique({ where: { saleId } });
        if (found) return found;
      }
      throw error;
    }
  }

  /** Genera, firma y envía el comprobante, y consulta la autorización. */
  async emit(id: string, actorId?: string) {
    const current = await this.prisma.sriInvoice.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Comprobante SRI no encontrado');
    if (current.status === 'AUTHORIZED') return this.get(id);

    const settings = await this.getSettings();
    if (!/^\d{13}$/.test(settings.ruc)) {
      throw new BadRequestException('Configure un RUC de 13 dígitos en Configuración');
    }

    const stale = new Date(Date.now() - 60_000);
    const claim = await this.prisma.sriInvoice.updateMany({
      where: {
        id,
        OR: [
          { status: { notIn: ['SENT', 'AUTHORIZED'] } },
          { status: 'SENT', lastAttemptAt: { lt: stale } },
        ],
      },
      data: { status: 'SENT', attempts: { increment: 1 }, lastAttemptAt: new Date() },
    });
    if (claim.count === 0) return this.get(id);

    const invoice = await this.prisma.sriInvoice.findUniqueOrThrow({
      where: { id },
      include: invoiceInclude,
    });
    const environment: SriEnvironment =
      invoice.environment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';

    const unsignedXml =
      invoice.xmlUnsigned ?? buildInvoiceXml(this.buildXmlInput(invoice, settings));
    if (!invoice.xmlUnsigned) {
      await this.prisma.sriInvoice.update({ where: { id }, data: { xmlUnsigned: unsignedXml } });
    }

    const certificate = await this.certificates.load();
    if (!certificate) {
      await this.markError(id, 'CERTIFICATE_MISSING', 'Certificado de firma electrónica no configurado');
      throw new BadRequestException(
        'Certificado de firma electrónica no configurado. Cárguelo en Configuración > SRI.',
      );
    }

    try {
      const signedXml = signInvoiceXml(unsignedXml, certificate);
      await this.prisma.sriInvoice.update({
        where: { id },
        data: { status: 'SIGNED', xmlSigned: signedXml, errorCode: null, errorMessage: null },
      });

      const reception = await this.client.send(signedXml, environment);
      if (reception.status === 'ERROR') {
        await this.markError(id, 'RECEPTION_ERROR', messagesToText(reception.messages));
        return this.get(id);
      }
      if (reception.status === 'RETURNED') {
        await this.markRejected(id, reception.messages);
        return this.get(id);
      }

      await this.prisma.sriInvoice.update({
        where: { id },
        data: { status: 'RECEIVED', errorCode: null, errorMessage: null },
      });

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const authorization = await this.client.authorize(invoice.accessKey, environment);
        if (authorization.status === 'AUTHORIZED') {
          await this.prisma.sriInvoice.update({
            where: { id },
            data: {
              status: 'AUTHORIZED',
              authorizationNumber: authorization.authorizationNumber,
              authorizedAt: authorization.authorizedAt ?? new Date(),
              authorizedXml: authorization.authorizedXml,
              errorCode: null,
              errorMessage: null,
            },
          });
          await this.audit.log({
            userId: actorId,
            action: 'SRI_INVOICE_AUTHORIZED',
            entity: 'SriInvoice',
            entityId: id,
            meta: {
              accessKey: invoice.accessKey,
              authorizationNumber: authorization.authorizationNumber,
            },
          });
          return this.get(id);
        }
        if (authorization.status === 'NOT_AUTHORIZED') {
          await this.markRejected(id, authorization.messages);
          return this.get(id);
        }
        if (authorization.status === 'ERROR') {
          await this.markError(id, 'AUTHORIZATION_ERROR', messagesToText(authorization.messages));
          return this.get(id);
        }
        if (attempt < 2) await sleep(2000);
      }

      // El SRI aún no autoriza: queda recibido para reintentar más tarde.
      return this.get(id);
    } catch (error) {
      await this.markError(id, 'EMISSION_ERROR', (error as Error).message);
      throw error;
    }
  }

  async retry(id: string, actorId?: string) {
    return this.emit(id, actorId);
  }

  private async markError(id: string, code: string, message: string) {
    await this.prisma.sriInvoice.update({
      where: { id },
      data: { status: 'ERROR', errorCode: code, errorMessage: message },
    });
  }

  private async markRejected(id: string, messages: SriMessage[]) {
    await this.prisma.sriInvoice.update({
      where: { id },
      data: {
        status: 'REJECTED',
        errorCode: messages[0]?.identifier ?? 'REJECTED',
        errorMessage: messagesToText(messages),
      },
    });
  }

  private buildXmlInput(
    invoice: InvoiceWithSale,
    settings: BusinessSettings,
  ): InvoiceXmlInput {
    const { sale } = invoice;
    const customer = sale.customer;
    const identificationType: BuyerIdentificationType = customer
      ? (customer.identificationType as BuyerIdentificationType)
      : 'CONSUMIDOR_FINAL';

    const lines = sale.items.map((item) => {
      const rate = Number(item.taxRate);
      const base = Number(item.subtotal);
      const discountNet =
        Number(item.discount) > 0 ? round2(Number(item.discount) / (1 + rate / 100)) : 0;
      return {
        code: item.sku || item.productId || 'ITEM',
        description: item.productName,
        quantity: item.quantity,
        unitPriceWithoutTax:
          item.quantity > 0 ? round6((base + discountNet) / item.quantity) : base,
        discount: discountNet,
        taxRate: rate,
        taxAmount: Number(item.taxAmount),
        subtotal: base,
      };
    });

    const additionalInfo: Array<{ name: string; value: string }> = [];
    if (customer?.email) additionalInfo.push({ name: 'Email', value: customer.email });
    if (sale.paymentMethod) additionalInfo.push({ name: 'FormaPago', value: sale.paymentMethod });

    return {
      environment: invoice.environment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST',
      accessKey: invoice.accessKey,
      issueDate: sale.createdAt,
      company: {
        ruc: settings.ruc,
        legalName: settings.businessName,
        tradeName: settings.tradeName,
        address: settings.address,
        establishment: invoice.establishment,
        emissionPoint: invoice.emissionPoint,
        contributorSpecial: settings.sriContributorSpecial,
        accountingRequired: settings.sriAccountingRequired,
      },
      buyer: customer
        ? {
            identificationType,
            identification: customer.identification,
            name: customer.name,
            address: customer.address,
          }
        : {
            identificationType: 'CONSUMIDOR_FINAL',
            identification: '9999999999999',
            name: 'CONSUMIDOR FINAL',
          },
      lines,
      subtotal: Number(sale.subtotal),
      discount: Number(sale.discount),
      tax: Number(sale.tax),
      total: Number(sale.total),
      paymentMethod: sale.paymentMethod,
      additionalInfo,
    };
  }

  async list(query: QuerySriInvoicesDto) {
    const where: Prisma.SriInvoiceWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { accessKey: { contains: query.search } },
              { sale: { number: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, invoices] = await this.prisma.$transaction([
      this.prisma.sriInvoice.count({ where }),
      this.prisma.sriInvoice.findMany({
        where,
        include: invoiceInclude,
        orderBy: { createdAt: 'desc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);
    return {
      data: invoices.map(toDto),
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async get(id: string) {
    const invoice = await this.prisma.sriInvoice.findUnique({
      where: { id },
      include: invoiceInclude,
    });
    if (!invoice) throw new NotFoundException('Comprobante SRI no encontrado');
    return toDto(invoice);
  }

  async getXml(id: string) {
    const invoice = await this.prisma.sriInvoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException('Comprobante SRI no encontrado');
    return {
      id: invoice.id,
      accessKey: invoice.accessKey,
      status: invoice.status,
      xml: invoice.authorizedXml ?? invoice.xmlSigned ?? invoice.xmlUnsigned ?? null,
    };
  }

  async ride(id: string): Promise<Buffer> {
    const invoice = await this.prisma.sriInvoice.findUnique({
      where: { id },
      include: invoiceInclude,
    });
    if (!invoice) throw new NotFoundException('Comprobante SRI no encontrado');
    const settings = await this.getSettings();
    const { sale } = invoice;

    const document = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    const completed = new Promise<Buffer>((resolve) => {
      document.on('end', () => resolve(Buffer.concat(chunks)));
    });

    document.fontSize(16).text(settings.businessName, { align: 'center' });
    document.fontSize(9).text(`RUC: ${settings.ruc}`, { align: 'center' });
    document.text(`Dirección: ${settings.address}`, { align: 'center' });
    document.moveDown();
    document.fontSize(13).text('FACTURA', { align: 'center' });
    document
      .fontSize(9)
      .text(
        `No. ${invoice.establishment}-${invoice.emissionPoint}-${invoice.sequential}`,
        { align: 'center' },
      );
    document.moveDown();

    document.fontSize(9);
    document.text(`Fecha de emisión: ${sale.createdAt.toLocaleString('es-EC')}`);
    if (sale.customer) {
      document.text(`Cliente: ${sale.customer.name}`);
      document.text(`Identificación: ${sale.customer.identification}`);
    } else {
      document.text('Cliente: CONSUMIDOR FINAL');
    }
    document.moveDown();

    const startX = 40;
    const columns = [startX, startX + 250, startX + 300, startX + 370, startX + 450];
    document.fontSize(8).text('Descripción', columns[0], document.y);
    document.text('Cant.', columns[1], document.y);
    document.text('P. unit.', columns[2], document.y);
    document.text('IVA', columns[3], document.y);
    document.text('Total', columns[4], document.y);
    document.moveDown(0.5);
    document
      .moveTo(startX, document.y)
      .lineTo(555, document.y)
      .stroke();
    document.moveDown(0.5);

    for (const item of sale.items) {
      const y = document.y;
      document.fontSize(8).text(item.productName, columns[0], y, { width: 200 });
      document.text(String(item.quantity), columns[1], y);
      document.text(Number(item.unitPrice).toFixed(2), columns[2], y);
      document.text(Number(item.taxAmount).toFixed(2), columns[3], y);
      document.text(Number(item.total).toFixed(2), columns[4], y);
      document.moveDown(0.5);
    }

    document.moveDown();
    document.fontSize(9);
    document.text(`Subtotal: $${Number(sale.subtotal).toFixed(2)}`, { align: 'right' });
    document.text(`Descuento: $${Number(sale.discount).toFixed(2)}`, { align: 'right' });
    document.text(`IVA: $${Number(sale.tax).toFixed(2)}`, { align: 'right' });
    document.text(`TOTAL: $${Number(sale.total).toFixed(2)}`, { align: 'right' });
    document.moveDown();

    document.fontSize(8);
    document.text(`Clave de acceso: ${invoice.accessKey}`);
    document.text(
      invoice.authorizationNumber
        ? `Número de autorización: ${invoice.authorizationNumber}`
        : `Estado SRI: ${invoice.status}`,
    );
    if (invoice.authorizedAt) {
      document.text(`Fecha de autorización: ${invoice.authorizedAt.toLocaleString('es-EC')}`);
    }
    if (invoice.errorMessage) {
      document.text(`Observación: ${invoice.errorMessage}`);
    }
    document.text(`Ambiente: ${invoice.environment === 'PRODUCTION' ? 'Producción' : 'Pruebas'}`);

    document.end();
    return completed;
  }
}

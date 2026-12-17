/**
 * Almacenamiento seguro del certificado de firma electrónica (.p12).
 *
 * El certificado se procesa una sola vez: se extraen la clave privada y el
 * certificado X.509 y se guardan cifrados con AES-256-GCM. La contraseña del
 * .p12 nunca se persiste.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import forge from 'node-forge';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import type { SigningMaterial } from './xml-signer';

interface StoredCertificate {
  privateKeyPem: string;
  certificateBase64: string;
  certificateDigestBase64: string;
  issuerName: string;
  serialNumber: string;
  subject: string;
  expiresAt: string;
}

function escapeRdn(value: string): string {
  return value.replace(/([,+"\\<>;=])/g, '\\$1');
}

function formatX500(
  attributes: Array<{ shortName?: string; name?: string; value?: string | unknown[] }>,
): string {
  return [...attributes]
    .reverse()
    .map(
      (attribute) =>
        `${attribute.shortName ?? attribute.name}=${escapeRdn(String(attribute.value ?? ''))}`,
    )
    .join(',');
}

@Injectable()
export class SriCertificateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  private certificateDir(): string {
    return this.config.get<string>('SRI_CERT_DIR') ?? join(process.cwd(), 'data', 'sri');
  }

  private certificateFile(): string {
    return join(this.certificateDir(), 'certificate.enc');
  }

  private masterKey(): Buffer {
    const configured = this.config.get<string>('SRI_CERT_KEY');
    if (configured) {
      const decoded = Buffer.from(configured, 'base64');
      return decoded.length === 32 ? decoded : createHash('sha256').update(configured).digest();
    }

    const keyFile = join(this.certificateDir(), 'master.key');
    if (existsSync(keyFile)) {
      return Buffer.from(readFileSync(keyFile, 'utf8').trim(), 'base64');
    }
    const key = randomBytes(32);
    mkdirSync(dirname(keyFile), { recursive: true });
    writeFileSync(keyFile, key.toString('base64'), { mode: 0o600 });
    return key;
  }

  private encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.masterKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':');
  }

  private decrypt(payload: string): string {
    const [iv, tag, data] = payload.split(':');
    if (!iv || !tag || !data) {
      throw new BadRequestException('El certificado almacenado está corrupto');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.masterKey(),
      Buffer.from(iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  async save(p12Base64: string, password: string, actorId: string): Promise<{
    subject: string;
    expiresAt: Date;
  }> {
    const clean = p12Base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!clean || !password) {
      throw new BadRequestException('Debe enviar el archivo .p12 y su contraseña');
    }

    let certificate: forge.pki.Certificate;
    let privateKey: forge.pki.PrivateKey;
    try {
      const p12 = forge.pkcs12.pkcs12FromAsn1(
        forge.asn1.fromDer(forge.util.decode64(clean)),
        password,
      );
      const certBags =
        p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
      const keyBags = [
        ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
          forge.pki.oids.pkcs8ShroudedKeyBag
        ] ?? []),
        ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
      ];
      const certs = certBags.map((bag) => bag.cert).filter(Boolean) as forge.pki.Certificate[];
      const keys = keyBags.map((bag) => bag.key).filter(Boolean) as forge.pki.PrivateKey[];
      if (certs.length === 0 || keys.length === 0) {
        throw new Error('El archivo no contiene certificado y clave privada');
      }
      privateKey = keys[0];
      const keyN = (privateKey as unknown as { n?: { equals?: (other: unknown) => boolean } }).n;
      certificate =
        certs.find((cert) => {
          const certN = (cert.publicKey as unknown as { n?: { equals?: (other: unknown) => boolean } }).n;
          return keyN && certN?.equals?.(keyN);
        }) ?? certs[0];
    } catch (error) {
      throw new BadRequestException(
        `No se pudo abrir el certificado .p12: ${(error as Error).message}. Verifique el archivo y la contraseña.`,
      );
    }

    const now = new Date();
    if (certificate.validity.notAfter < now) {
      throw new BadRequestException(
        `El certificado expiró el ${certificate.validity.notAfter.toLocaleDateString('es-EC')}`,
      );
    }

    const der = Buffer.from(
      forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes(),
      'binary',
    );
    const serialHex = certificate.serialNumber?.replace(/^0+/, '') || '0';
    const stored: StoredCertificate = {
      privateKeyPem: forge.pki.privateKeyToPem(privateKey),
      certificateBase64: der.toString('base64'),
      certificateDigestBase64: createHash('sha1').update(der).digest('base64'),
      issuerName: formatX500(certificate.issuer.attributes),
      serialNumber: BigInt(`0x${serialHex}`).toString(10),
      subject: certificate.subject.attributes
        .map((attribute) => `${attribute.shortName ?? attribute.name}=${attribute.value}`)
        .join(', '),
      expiresAt: certificate.validity.notAfter.toISOString(),
    };

    mkdirSync(this.certificateDir(), { recursive: true });
    writeFileSync(this.certificateFile(), this.encrypt(JSON.stringify(stored)), {
      mode: 0o600,
    });

    await this.prisma.businessSettings.upsert({
      where: { id: 'main' },
      update: {
        sriCertificateSubject: stored.subject,
        sriCertificateExpiresAt: new Date(stored.expiresAt),
        sriCertificateUpdatedAt: now,
      },
      create: {
        id: 'main',
        sriCertificateSubject: stored.subject,
        sriCertificateExpiresAt: new Date(stored.expiresAt),
        sriCertificateUpdatedAt: now,
      },
    });

    await this.audit.log({
      userId: actorId,
      action: 'SRI_CERTIFICATE_UPLOADED',
      entity: 'BusinessSettings',
      entityId: 'main',
      meta: { subject: stored.subject, expiresAt: stored.expiresAt },
    });

    return { subject: stored.subject, expiresAt: new Date(stored.expiresAt) };
  }

  async load(): Promise<SigningMaterial | null> {
    if (!existsSync(this.certificateFile())) return null;
    const stored = JSON.parse(this.decrypt(readFileSync(this.certificateFile(), 'utf8'))) as StoredCertificate;
    return {
      privateKeyPem: stored.privateKeyPem,
      certificateBase64: stored.certificateBase64,
      certificateDigestBase64: stored.certificateDigestBase64,
      issuerName: stored.issuerName,
      serialNumber: stored.serialNumber,
    };
  }

  async status(): Promise<{
    configured: boolean;
    subject: string | null;
    expiresAt: Date | null;
  }> {
    const settings = await this.prisma.businessSettings.findUnique({ where: { id: 'main' } });
    return {
      configured: existsSync(this.certificateFile()),
      subject: settings?.sriCertificateSubject ?? null,
      expiresAt: settings?.sriCertificateExpiresAt ?? null,
    };
  }

  async remove(actorId: string): Promise<void> {
    if (!existsSync(this.certificateFile())) {
      throw new NotFoundException('No hay certificado configurado');
    }
    rmSync(this.certificateFile(), { force: true });
    await this.prisma.businessSettings.update({
      where: { id: 'main' },
      data: {
        sriCertificateSubject: null,
        sriCertificateExpiresAt: null,
        sriCertificateUpdatedAt: new Date(),
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'SRI_CERTIFICATE_REMOVED',
      entity: 'BusinessSettings',
      entityId: 'main',
    });
  }
}

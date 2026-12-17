import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import type { User } from '@prisma/client';
import type { Role } from '@veltro/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { verifyPassword } from '../../common/security/password';
import type { LoginDto } from './dto';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: Date;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

function ttlToSeconds(value: string): number {
  const factors: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const match = /^(\d+)([smhd])$/.exec(value.trim());
  if (!match) return Number(value) || 900;
  return Number(match[1]) * (factors[match[2]] ?? 1);
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class AuthService {
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {
    this.accessTtlSeconds = ttlToSeconds(this.config.get<string>('JWT_ACCESS_TTL') ?? '15m');
    this.refreshTtlDays = Number(this.config.get<string>('REFRESH_TOKEN_TTL_DAYS') ?? 7);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
  }

  private signAccessToken(user: User): Promise<string> {
    return this.jwt.signAsync(
      { sub: user.id, email: user.email, name: user.name, role: user.role, type: 'access' },
      { expiresIn: this.accessTtlSeconds },
    );
  }

  private async issueTokens(user: User): Promise<TokenPair> {
    const accessToken = await this.signAccessToken(user);
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: this.refreshExpiry(),
      },
    });
    return { accessToken, refreshToken };
  }

  async login(dto: LoginDto, ip?: string) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const validPassword = user ? await verifyPassword(dto.password, user.passwordHash) : false;

    if (!user || !validPassword || !user.active) {
      await this.audit.log({ action: 'LOGIN_FAILED', entity: 'Auth', meta: { email }, ip });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const tokens = await this.issueTokens(user);
    await this.audit.log({
      userId: user.id,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      ip,
    });

    return { ...tokens, user: toPublicUser(user) };
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.active) {
      throw new UnauthorizedException('Sesión inválida o expirada');
    }

    const newRefreshToken = randomBytes(48).toString('base64url');
    const accessToken = await this.signAccessToken(stored.user);

    await this.prisma.$transaction(async (tx) => {
      // Rotación atómica: si otro proceso ya usó este token, no se emite otro.
      const revoked = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count === 0) {
        throw new UnauthorizedException('Sesión inválida o expirada');
      }
      await tx.refreshToken.create({
        data: {
          userId: stored.userId,
          tokenHash: this.hashToken(newRefreshToken),
          expiresAt: this.refreshExpiry(),
        },
      });
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: toPublicUser(stored.user),
    };
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { message: 'Sesión cerrada' };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.active) throw new UnauthorizedException('Usuario no disponible');
    return toPublicUser(user);
  }
}

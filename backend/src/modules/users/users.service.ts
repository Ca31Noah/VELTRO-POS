import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma, User } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { hashPassword } from '../../common/security/password';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import { toPublicUser } from '../auth/auth.service';
import type { CreateUserDto, QueryUsersDto, UpdateUserDto } from './dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async findAll(query: QueryUsersDto) {
    const where: Prisma.UserWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: users.map(toPublicUser),
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return toPublicUser(user);
  }

  async create(dto: CreateUserDto, actorId: string) {
    const rounds = Number(this.config.get('BCRYPT_ROUNDS') ?? 10);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        passwordHash: await hashPassword(dto.password, rounds),
        role: dto.role,
        active: dto.active ?? true,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'USER_CREATED',
      entity: 'User',
      entityId: user.id,
      meta: { email: user.email, role: user.role },
    });
    return toPublicUser(user);
  }

  private async ensureAdminRemains(target: User, next: { role?: string; active?: boolean }) {
    const losesAdmin =
      target.role === 'ADMIN' &&
      target.active &&
      (next.role === 'SELLER' || next.active === false);
    if (!losesAdmin) return;

    const activeAdmins = await this.prisma.user.count({
      where: { role: 'ADMIN', active: true },
    });
    if (activeAdmins <= 1) {
      throw new BadRequestException('Debe existir al menos un administrador activo');
    }
  }

  async update(id: string, dto: UpdateUserDto, actorId: string) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Usuario no encontrado');

    if (id === actorId && dto.active === false) {
      throw new BadRequestException('No puede desactivar su propio usuario');
    }
    await this.ensureAdminRemains(target, { role: dto.role, active: dto.active });

    const rounds = Number(this.config.get('BCRYPT_ROUNDS') ?? 10);
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        email: dto.email?.trim().toLowerCase(),
        role: dto.role,
        active: dto.active,
        passwordHash: dto.password ? await hashPassword(dto.password, rounds) : undefined,
      },
    });

    if (dto.active === false || dto.password) {
      // Cierra sesiones abiertas al desactivar o cambiar contraseña.
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      userId: actorId,
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: id,
      meta: { fields: Object.keys(dto) },
    });
    return toPublicUser(user);
  }

  async deactivate(id: string, actorId: string) {
    if (id === actorId) {
      throw new BadRequestException('No puede desactivar su propio usuario');
    }
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Usuario no encontrado');
    await this.ensureAdminRemains(target, { active: false });

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { active: false } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId: actorId,
      action: 'USER_DEACTIVATED',
      entity: 'User',
      entityId: id,
    });
    return { message: 'Usuario desactivado' };
  }
}

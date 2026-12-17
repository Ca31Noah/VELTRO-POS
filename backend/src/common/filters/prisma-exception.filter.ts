import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Error de base de datos';

    switch (exception.code) {
      case 'P2002': {
        const target = Array.isArray(exception.meta?.target)
          ? (exception.meta?.target as string[]).join(', ')
          : 'un campo único';
        status = HttpStatus.CONFLICT;
        message = `Ya existe un registro con el mismo valor en: ${target}`;
        break;
      }
      case 'P2025':
        status = HttpStatus.NOT_FOUND;
        message = 'El registro solicitado no existe';
        break;
      case 'P2003':
        status = HttpStatus.BAD_REQUEST;
        message = 'La referencia indicada no existe o está en uso';
        break;
      case 'P2034':
        status = HttpStatus.CONFLICT;
        message = 'Conflicto de concurrencia, intente nuevamente';
        break;
      default:
        this.logger.error(`Error Prisma ${exception.code}: ${exception.message}`);
    }

    response.status(status).json({ statusCode: status, message, error: exception.code });
  }
}

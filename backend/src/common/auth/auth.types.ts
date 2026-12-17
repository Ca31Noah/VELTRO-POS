import type { Request } from 'express';
import type { Role } from '@veltro/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  type: 'access';
}

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

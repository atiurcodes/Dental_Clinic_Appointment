import { UserRole } from '../../generated/prisma/client.js';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  dentistId: number | null;
  dentistName: string | null;
}

export interface JwtPayload {
  sub: number;
  email: string;
  role: UserRole;
  dentistId: number | null;
}

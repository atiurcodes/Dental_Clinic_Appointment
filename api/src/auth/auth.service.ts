import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';
import { AuthUser, JwtPayload } from './types/auth-user.type.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.db.user.findUnique({
      where: { email: normalizedEmail },
      include: { dentist: { select: { displayName: true, active: true } } },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.role === 'DENTIST' && (!user.dentistId || !user.dentist?.active)) {
      throw new UnauthorizedException('Dentist account is inactive.');
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      dentistId: user.dentistId,
    };

    const accessToken = await this.jwt.signAsync(payload);

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      dentistId: user.dentistId,
      dentistName: user.dentist?.displayName ?? null,
    };

    return { accessToken, user: authUser };
  }
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthUser, JwtPayload } from './types/auth-user.type.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly db: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.db.user.findUnique({
      where: { id: payload.sub },
      include: { dentist: { select: { displayName: true, active: true } } },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid authentication token.');
    }

    if (user.role === 'DENTIST' && (!user.dentistId || !user.dentist?.active)) {
      throw new UnauthorizedException('Dentist profile is inactive or missing.');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      dentistId: user.dentistId,
      dentistName: user.dentist?.displayName ?? null,
    };
  }
}

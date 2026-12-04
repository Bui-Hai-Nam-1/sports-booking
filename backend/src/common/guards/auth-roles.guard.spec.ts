
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { JwtStrategy } from '../../modules/auth/strategies/jwt.strategy';
import { Reflector } from '@nestjs/core';
import {
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { sign } from 'jsonwebtoken';

describe('Auth & Roles Guards', () => {
  let authGuard: JwtAuthGuard;
  let rolesGuard: RolesGuard;
  let reflector: Reflector;
  let prismaMock: {
    user: {
      findUnique: jest.Mock;
    };
  };

  const jwtSecret = 'test-jwt-secret';

  const createContext = (request: any) =>
    ({
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({}),
        getNext: () => jest.fn(),
      }),
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
    }) as any;

  beforeEach(() => {
    authGuard = new JwtAuthGuard();
    reflector = new Reflector();
    rolesGuard = new RolesGuard(reflector);

    prismaMock = {
      user: {
        findUnique: jest.fn(),
      },
    };

    const configMock = {
      getOrThrow: jest.fn().mockReturnValue(jwtSecret),
    };

    // Register the real JWT strategy with Passport.
    new JwtStrategy(
      configMock as unknown as ConfigService,
      prismaMock as unknown as PrismaService,
    );
  });

  it('Scenario 12a: should throw UnauthorizedException when no Authorization header', async () => {
    const context = createContext({
      headers: {},
    });

    await expect(authGuard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('Scenario 12b: should authenticate valid Bearer token', async () => {
    const user = {
      id: 'u1',
      email: 'test@sports.com',
      role: UserRole.CUSTOMER,
      isActive: true,
    };

    prismaMock.user.findUnique.mockResolvedValue(user);

    const token = sign(
      {
        sub: user.id,
        email: user.email,
      },
      jwtSecret,
      { expiresIn: '1h' },
    );

    const req: any = {
      headers: {
        authorization: `Bearer ${token}`,
      },
    };

    const context = createContext(req);

    await expect(authGuard.canActivate(context)).resolves.toBe(true);

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    expect(req.user).toMatchObject({
      id: user.id,
      userId: user.id,
      email: user.email,
      role: UserRole.CUSTOMER,
    });
  });

  it('Scenario 12c: should reject inactive or missing users', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const token = sign(
      {
        sub: 'missing-user',
        email: 'missing@sports.com',
      },
      jwtSecret,
      { expiresIn: '1h' },
    );

    const context = createContext({
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    await expect(authGuard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('Scenario 12d: RolesGuard should throw ForbiddenException when role does not match', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.ADMIN]);

    const context = createContext({
      user: {
        id: 'u1',
        role: UserRole.CUSTOMER,
      },
    });

    expect(() => rolesGuard.canActivate(context)).toThrow(
      ForbiddenException,
    );
  });

  it('Scenario 12e: RolesGuard allows when role matches', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.ADMIN]);

    const context = createContext({
      user: {
        id: 'admin1',
        role: UserRole.ADMIN,
      },
    });

    expect(rolesGuard.canActivate(context)).toBe(true);
  });
});

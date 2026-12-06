import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
  };
  let jwtService: {
    signAsync: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('hashes password, creates a member user, and returns an access token', async () => {
      const createdAt = new Date('2026-12-06T10:00:00.000Z');
      const createdUser = {
        id: 1,
        name: 'Jane Reader',
        email: 'jane@example.com',
        role: Role.member,
        createdAt,
      };

      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(createdUser);
      jwtService.signAsync.mockResolvedValue('signed-jwt-token');

      const result = await service.register({
        name: '  Jane Reader  ',
        email: '  Jane@Example.COM ',
        password: 'password123',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'jane@example.com' },
      });

      const createCall = prisma.user.create.mock.calls[0][0];
      expect(createCall.data.email).toBe('jane@example.com');
      expect(createCall.data.name).toBe('Jane Reader');
      expect(createCall.data.role).toBe(Role.member);
      expect(createCall.data.passwordHash).not.toBe('password123');
      expect(
        await bcrypt.compare('password123', createCall.data.passwordHash),
      ).toBe(true);

      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 1,
        email: 'jane@example.com',
        role: Role.member,
      });
      expect(result).toEqual({
        access_token: 'signed-jwt-token',
        user: createdUser,
      });
    });

    it('throws ConflictException when email is already registered', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 5,
        email: 'jane@example.com',
      });

      await expect(
        service.register({
          email: 'jane@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('returns access_token and sanitized user when credentials are valid', async () => {
      const passwordHash = await bcrypt.hash('secret123', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash,
        role: Role.admin,
      });
      jwtService.signAsync.mockResolvedValue('admin-jwt-token');

      const result = await service.login({
        email: ' Admin@Example.com ',
        password: 'secret123',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'admin@example.com' },
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 2,
        email: 'admin@example.com',
        role: Role.admin,
      });
      expect(result).toEqual({
        access_token: 'admin-jwt-token',
        user: {
          id: 2,
          name: 'Admin User',
          email: 'admin@example.com',
          role: Role.admin,
        },
      });
    });

    it('throws UnauthorizedException when email does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'missing@example.com',
          password: 'secret123',
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it('throws UnauthorizedException when password does not match', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 3,
        name: 'Reader',
        email: 'reader@example.com',
        passwordHash,
        role: Role.member,
      });

      await expect(
        service.login({
          email: 'reader@example.com',
          password: 'wrong-password',
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('getProfile', () => {
    it('returns the user profile without passwordHash', async () => {
      const profile = {
        id: 1,
        name: 'Jane Reader',
        email: 'jane@example.com',
        role: Role.member,
        createdAt: new Date('2026-12-06T10:00:00.000Z'),
      };
      prisma.user.findUnique.mockResolvedValue(profile);

      const result = await service.getProfile(1);

      expect(result).toEqual(profile);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });
    });

    it('throws NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile(999)).rejects.toThrow(NotFoundException);
    });
  });
});

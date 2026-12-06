import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface AuthUserResponse {
  id: number;
  name: string | null;
  email: string;
  role: Role;
  createdAt?: Date;
}

export interface AuthTokenResponse {
  access_token: string;
  user: AuthUserResponse;
}

const BCRYPT_SALT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /** Register a new member account with a hashed password and return a signed JWT. */
  async register(dto: RegisterDto): Promise<AuthTokenResponse> {
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    const trimmedName = dto.name?.trim();

    const createdUser = await this.prisma.user.create({
      data: {
        name: trimmedName ? trimmedName : null,
        email,
        passwordHash,
        role: Role.member,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    const access_token = await this.signToken(createdUser);

    return {
      access_token,
      user: createdUser,
    };
  }

  /** Authenticate an existing user by email and password and return a signed JWT. */
  async login(dto: LoginDto): Promise<AuthTokenResponse> {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const safeUser: AuthUserResponse = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    const access_token = await this.signToken(safeUser);

    return {
      access_token,
      user: safeUser,
    };
  }

  /** Return the authenticated user's public profile without password hash. */
  async getProfile(userId: number): Promise<AuthUserResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  private signToken(user: {
    id: number;
    email: string;
    role: Role | string;
  }): Promise<string> {
    return this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }
}

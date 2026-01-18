import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { name: dto.name },
    });

    if (existingUser) {
      throw new ConflictException('Username already taken');
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);

    // Create user
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        passwordHash,
        encryptionKeySalt: dto.encryptionKeySalt,
      },
      select: {
        id: true,
        name: true,
        createdAt: true,
        encryptionKeySalt: true,
      },
    });

    // Generate token
    const token = this.generateToken(user.id, user.name);

    return {
      user: {
        id: user.id,
        name: user.name,
        createdAt: user.createdAt,
        encryptionKeySalt: user.encryptionKeySalt,
      },
      token,
    };
  }

  async login(dto: LoginDto) {
    // Find user
    const user = await this.prisma.user.findUnique({
      where: { name: dto.name },
      select: {
        id: true,
        name: true,
        passwordHash: true,
        createdAt: true,
        encryptionKeySalt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Generate token
    const token = this.generateToken(user.id, user.name);

    return {
      user: {
        id: user.id,
        name: user.name,
        createdAt: user.createdAt,
        encryptionKeySalt: user.encryptionKeySalt,
      },
      token,
    };
  }

  async validateUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        createdAt: true,
      },
    });

    return user;
  }

  private generateToken(userId: string, name: string): string {
    return this.jwtService.sign({
      sub: userId,
      name,
    });
  }
}

// Get-Process -Name mongod -ErrorAction SilentlyContinue | Stop-Process -Force ; Start-Sleep -Seconds 1 ; Remove-Item "C:\Users\hacni\OneDrive\Documents\Projects\Noted\mongodb-data\mongod.lock" -Force -ErrorAction SilentlyContinue ; mongod --dbpath "C:\Users\hacni\OneDrive\Documents\Projects\Noted\mongodb-data" --port 27019 --bind_ip 127.0.0.1 --replSet rs0
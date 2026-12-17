import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  PasswordHasher,
  RefreshTokenError,
  TokenService,
} from '@nestjs/authentication';
import {
  isEmailIdentifier,
  normalizeIndianPhone,
  type AuthResponse,
  type AuthTokens,
  type AuthUser,
  type MeResponse,
} from '@libms/shared';
import { PlatformAdmins } from '../../common/guards/platform-admin.guard.js';
import { PrismaService } from '../../database/prisma.service.js';
import { rethrowUniqueViolation } from '../../common/utils/prisma-errors.js';
import type { Library, User } from '../../generated/prisma/client.js';
import { toAuthUser, toLibrarySummary } from './user-mapper.js';

export interface SignupData {
  libraryName: string;
  ownerName: string;
  email?: string;
  phone?: string;
  password: string;
}

const WRONG_CREDENTIALS = 'Wrong email/mobile number or password';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly admins: PlatformAdmins,
  ) {}

  /** Creates a new library (tenant) and its owner login, and signs the owner in. */
  async signup(data: SignupData): Promise<AuthResponse> {
    const passwordHash = await this.passwords.hash(data.password);
    let owner: User & { library: Library };
    try {
      owner = await this.prisma.user.create({
        data: {
          name: data.ownerName,
          email: data.email ?? null,
          phone: data.phone ?? null,
          passwordHash,
          role: 'OWNER',
          library: { create: { name: data.libraryName } },
        },
        include: { library: true },
      });
    } catch (error) {
      rethrowUniqueViolation(error);
    }
    return this.signIn(owner);
  }

  /** Signs in with an email or an Indian mobile number, plus password. */
  async login(identifier: string, password: string): Promise<AuthResponse> {
    const where = isEmailIdentifier(identifier)
      ? { email: identifier.trim().toLowerCase() }
      : { phone: normalizeIndianPhone(identifier) ?? '' };
    const user = await this.prisma.user.findUnique({
      where,
      include: { library: true },
    });

    // verify() runs on a dummy hash when there is no user, so timing does not reveal who exists.
    const valid = await this.passwords.verify(password, user?.passwordHash);
    if (!user || !valid) throw new UnauthorizedException(WRONG_CREDENTIALS);
    if (!user.isActive)
      throw new ForbiddenException(
        'This login has been disabled by the library owner',
      );
    if (user.library.status === 'SUSPENDED') {
      throw new ForbiddenException('This library account is suspended');
    }
    return this.signIn(user);
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    try {
      return await this.tokens.refresh(refreshToken);
    } catch (error) {
      if (error instanceof RefreshTokenError) {
        throw new UnauthorizedException('Session expired, please log in again');
      }
      throw error;
    }
  }

  /** Signs out this device. Unknown tokens are ignored on purpose (RFC 7009). */
  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken);
  }

  async me(user: AuthUser): Promise<MeResponse> {
    const library = await this.prisma.library.findUnique({
      where: { id: user.libraryId },
    });
    if (!library) throw new NotFoundException('Library not found');
    return {
      user,
      library: toLibrarySummary(library),
      platformAdmin: this.admins.is(user),
    };
  }

  /** Changes the password, signs out every other device, and returns fresh tokens for this one. */
  async changePassword(
    user: AuthUser,
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthTokens> {
    const row = await this.prisma.user.findUnique({ where: { id: user.id } });
    const valid = await this.passwords.verify(
      currentPassword,
      row?.passwordHash,
    );
    if (!row || !valid)
      throw new UnauthorizedException('Current password is wrong');

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await this.passwords.hash(newPassword) },
    });
    await this.tokens.revokeAll(user.id);
    return this.tokens.issue(user.id, { method: 'password' });
  }

  private async signIn(
    user: User & { library: Library },
  ): Promise<AuthResponse> {
    const tokens = await this.tokens.issue(user.id, { method: 'password' });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return {
      user: toAuthUser(user),
      library: toLibrarySummary(user.library),
      tokens,
    };
  }
}

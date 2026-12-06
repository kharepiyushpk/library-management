import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ClientIpThrottlerGuard } from '../../common/guards/client-ip-throttler.guard.js';
import {
  changePasswordSchema,
  loginSchema,
  refreshSchema,
  signupSchema,
  type AuthResponse,
  type AuthTokens,
  type AuthUser,
  type MeResponse,
} from '@libms/shared';
import type { z } from 'zod';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @UseGuards(ClientIpThrottlerGuard)
  @Post('signup')
  signup(
    @Body({ schema: signupSchema }) body: z.output<typeof signupSchema>,
  ): Promise<AuthResponse> {
    return this.auth.signup(body);
  }

  @Public()
  @UseGuards(ClientIpThrottlerGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body({ schema: loginSchema }) body: z.output<typeof loginSchema>,
  ): Promise<AuthResponse> {
    return this.auth.login(body.identifier, body.password);
  }

  @Public()
  @UseGuards(ClientIpThrottlerGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Body({ schema: refreshSchema }) body: z.output<typeof refreshSchema>,
  ): Promise<AuthTokens> {
    return this.auth.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Body({ schema: refreshSchema }) body: z.output<typeof refreshSchema>,
  ): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<MeResponse> {
    return this.auth.me(user);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body({ schema: changePasswordSchema })
    body: z.output<typeof changePasswordSchema>,
  ): Promise<AuthTokens> {
    return this.auth.changePassword(
      user,
      body.currentPassword,
      body.newPassword,
    );
  }
}

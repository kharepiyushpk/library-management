import type { AuthUser } from '@libms/shared';

// Types @CurrentUser() and AuthenticationContext.user across the app.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}

import type { Role } from '../constants/roles.js';

export interface AuthUser {
  id: string;
  libraryId: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
}

export interface LibrarySummary {
  id: string;
  name: string;
  status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED';
}

export interface AuthTokens {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  refreshToken: string;
}

export interface AuthResponse {
  user: AuthUser;
  library: LibrarySummary;
  tokens: AuthTokens;
}

export interface MeResponse {
  user: AuthUser;
  library: LibrarySummary;
  /** May open the platform admin pages (PLATFORM_ADMIN_EMAILS). */
  platformAdmin: boolean;
}

export interface StaffMember extends AuthUser {
  isActive: boolean;
  createdAt: string;
  /** Branches they work at. Owners reach every branch, so theirs is empty. */
  branchIds: string[];
}

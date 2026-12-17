import type { Role } from '@libms/shared';

export const ROLE_LABEL = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  STAFF: 'Staff',
  STUDENT: 'Student',
} as const;

/** Mirrors the API's roles matrix, to hide buttons the user could not use anyway. */
export const can = {
  manageBranches: (role: Role) => role === 'OWNER',
  setPrices: (role: Role) => role === 'OWNER',
  editLayout: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  cancelBookings: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  deleteStudents: (role: Role) => role === 'OWNER',
  adjustFees: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  voidMoney: (role: Role) => role === 'OWNER',
  viewActivity: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  /** Message log and notices; the settings are the owner's. */
  viewMessages: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  messageSettings: (role: Role) => role === 'OWNER',
  manageStaff: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  viewReports: (role: Role) => role === 'OWNER' || role === 'MANAGER',
  importStudents: (role: Role) => role === 'OWNER' || role === 'MANAGER',
};

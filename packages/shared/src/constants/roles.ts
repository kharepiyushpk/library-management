export const ROLES = ['OWNER', 'MANAGER', 'STAFF', 'STUDENT'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that work at the library (not students). */
export const STAFF_ROLES = ['OWNER', 'MANAGER', 'STAFF'] as const;

/** Roles an owner or manager can give to a new staff login. */
export const ASSIGNABLE_STAFF_ROLES = ['MANAGER', 'STAFF'] as const;
export type AssignableStaffRole = (typeof ASSIGNABLE_STAFF_ROLES)[number];

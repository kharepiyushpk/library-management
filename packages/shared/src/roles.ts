export const ROLES = ['OWNER', 'MANAGER', 'STAFF', 'STUDENT'] as const;
export type Role = (typeof ROLES)[number];

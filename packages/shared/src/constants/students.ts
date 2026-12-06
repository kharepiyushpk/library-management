export const STUDENT_STATUSES = ['ACTIVE', 'LEFT', 'BLOCKED'] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];

export const ID_PROOF_TYPES = [
  'AADHAAR',
  'PAN',
  'VOTER_ID',
  'DRIVING_LICENCE',
  'PASSPORT',
  'COLLEGE_ID',
  'OTHER',
] as const;
export type IdProofType = (typeof ID_PROOF_TYPES)[number];

export const ID_PROOF_LABEL: Record<IdProofType, string> = {
  AADHAAR: 'Aadhaar',
  PAN: 'PAN card',
  VOTER_ID: 'Voter ID',
  DRIVING_LICENCE: 'Driving licence',
  PASSPORT: 'Passport',
  COLLEGE_ID: 'College ID',
  OTHER: 'Other',
};

export const BOOKING_STATUSES = ['ACTIVE', 'ENDED', 'CANCELLED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Why a booking stopped before its end date. */
export const BOOKING_END_REASONS = [
  'SEAT_CHANGE',
  'SWAP',
  'LEFT',
  'ENDED_EARLY',
  'CANCELLED',
] as const;
export type BookingEndReason = (typeof BOOKING_END_REASONS)[number];

/**
 * Where a student stands today, worked out from their bookings:
 * ACTIVE (has a seat today), EXPIRING (seat ends within EXPIRING_DAYS and nothing booked after),
 * UPCOMING (seat starts later), EXPIRED (had seats, none now or later), NO_SEAT (never booked).
 */
export const MEMBERSHIPS = ['ACTIVE', 'EXPIRING', 'UPCOMING', 'EXPIRED', 'NO_SEAT'] as const;
export type Membership = (typeof MEMBERSHIPS)[number];

export const EXPIRING_DAYS = 7;

/** Student list filters: a membership, or the student's own status. */
export const STUDENT_FILTERS = [
  'all',
  'active',
  'expiring',
  'upcoming',
  'expired',
  'no-seat',
  'dues',
  'left',
  'blocked',
] as const;
export type StudentFilter = (typeof STUDENT_FILTERS)[number];

export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const ID_PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ID_PROOF_TYPES_ALLOWED = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MEMBERSHIP_LABEL: Record<Membership, string> = {
  ACTIVE: 'Active',
  EXPIRING: 'Expiring soon',
  UPCOMING: 'Starts later',
  EXPIRED: 'Expired',
  NO_SEAT: 'No seat',
};

export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = {
  ACTIVE: 'Active',
  LEFT: 'Left',
  BLOCKED: 'Blocked',
};

export const STUDENT_FILTER_LABEL: Record<StudentFilter, string> = {
  all: 'All',
  active: 'Active',
  expiring: 'Expiring soon',
  upcoming: 'Starts later',
  expired: 'Expired',
  'no-seat': 'No seat',
  dues: 'Fees due',
  left: 'Left',
  blocked: 'Blocked',
};

export const BOOKING_END_REASON_LABEL: Record<BookingEndReason, string> = {
  SEAT_CHANGE: 'Seat changed',
  SWAP: 'Seats swapped',
  LEFT: 'Student left',
  ENDED_EARLY: 'Ended early',
  CANCELLED: 'Cancelled',
};

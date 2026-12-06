import type { PlanDurationUnit, SeatStatus, SeatType } from '../constants/setup.js';

export interface Branch {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  /** "HH:MM", or null when not set. */
  openTime: string | null;
  closeTime: string | null;
  open24Hours: boolean;
  rules: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface BranchSummary extends Branch {
  counts: { floors: number; seats: number; shifts: number; plans: number };
}

export interface Seat {
  id: string;
  floorId: string;
  label: string;
  row: number;
  col: number;
  type: SeatType;
  hasAc: boolean;
  hasLocker: boolean;
  status: SeatStatus;
}

export interface Floor {
  id: string;
  branchId: string;
  name: string;
  rows: number;
  cols: number;
  sortOrder: number;
  seats: Seat[];
}

export interface Shift {
  id: string;
  branchId: string;
  name: string;
  /** "HH:MM" */
  startTime: string;
  endTime: string;
  startMinute: number;
  endMinute: number;
  durationMinutes: number;
  isActive: boolean;
  sortOrder: number;
}

export interface Plan {
  id: string;
  branchId: string;
  shiftId: string;
  shiftName: string;
  name: string;
  durationUnit: PlanDurationUnit;
  durationCount: number;
  pricePaise: number;
  admissionFeePaise: number;
  securityDepositPaise: number;
  lockerFeePaise: number;
  isActive: boolean;
}

export interface Holiday {
  id: string;
  branchId: string;
  /** "YYYY-MM-DD" */
  date: string;
  name: string;
}

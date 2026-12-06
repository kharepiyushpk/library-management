import type { PaymentMode } from '../constants/fees.js';

export interface ShiftOccupancy {
  shiftId: string;
  name: string;
  startTime: string;
  endTime: string;
  seats: number;
  booked: number;
  free: number;
  /** booked ÷ seats, 0–100. */
  percent: number;
}

export interface ExpiringPlan {
  bookingId: string;
  studentId: string;
  studentName: string;
  admissionNo: number;
  phone: string;
  seatLabel: string;
  shiftName: string;
  endDate: string;
}

export interface Dashboard {
  today: string;
  branchId: string | null;
  collection: {
    todayPaise: number;
    todayCount: number;
    todayByMode: Partial<Record<PaymentMode, number>>;
    /** null for staff (they see today's collection only). */
    monthPaise: number | null;
    monthByMode: Partial<Record<PaymentMode, number>> | null;
  };
  dues: { totalPaise: number; overduePaise: number; defaulters: number };
  occupancy: { branchId: string; branchName: string; shifts: ShiftOccupancy[] }[];
  expiring: { count: number; items: ExpiringPlan[] };
  insideNow: number;
  students: { active: number; admissionsThisMonth: number; leftThisMonth: number };
}

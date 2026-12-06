import type {
  BookingEndReason,
  BookingStatus,
  IdProofType,
  Membership,
  StudentStatus,
} from '../constants/students.js';
import type { Seat, Shift } from './setup.js';

export interface Booking {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: number;
  branchId: string;
  seatId: string;
  seatLabel: string;
  floorName: string;
  shiftId: string;
  shiftName: string;
  /** "HH:MM", copied from the shift when booked. */
  startTime: string;
  endTime: string;
  planId: string;
  planName: string;
  /** "YYYY-MM-DD", both days included. */
  startDate: string;
  endDate: string;
  status: BookingStatus;
  endedReason: BookingEndReason | null;
  previousBookingId: string | null;
}

export interface StudentSummary {
  id: string;
  branchId: string;
  branchName: string;
  admissionNo: number;
  name: string;
  phone: string;
  status: StudentStatus;
  membership: Membership;
  hasPhoto: boolean;
  /** The booking covering today, else the next one, else the last one. */
  currentBooking: Booking | null;
  joinedOn: string;
  /** Fees still to pay across open invoices. */
  duePaise: number;
}

export interface Student extends StudentSummary {
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  examGoal: string | null;
  dateOfBirth: string | null;
  idProofType: IdProofType | null;
  idProofLast4: string | null;
  hasIdProof: boolean;
  notes: string | null;
  /** The student asked not to get WhatsApp / SMS messages. */
  messagesOff: boolean;
  createdAt: string;
  bookings: Booking[];
}

export interface StudentPage {
  items: StudentSummary[];
  total: number;
  page: number;
  pageSize: number;
}

/** How a seat stands for one shift on one day. */
export type SeatState = 'FREE' | 'BOOKED' | 'EXPIRING' | 'UNAVAILABLE';

export interface OccupancySeat extends Seat {
  state: SeatState;
  /** Bookings on this seat that overlap the shift that day (usually one). */
  bookings: Pick<
    Booking,
    'id' | 'studentId' | 'studentName' | 'admissionNo' | 'shiftName' | 'endDate'
  >[];
}

export interface Occupancy {
  date: string;
  shift: Shift;
  floors: { id: string; name: string; rows: number; cols: number; seats: OccupancySeat[] }[];
  counts: { total: number; free: number; booked: number; expiring: number; unavailable: number };
}

export interface Visit {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: number;
  phone: string;
  branchId: string;
  date: string;
  checkInAt: string;
  checkOutAt: string | null;
  /** Closed by the nightly job (no check-out was recorded). */
  autoClosed: boolean;
  /** Seat and shift of the booking on that day, if any. */
  seatLabel: string | null;
  shiftName: string | null;
  /** Minutes after the shift's start (plus grace); 0 = on time. */
  lateByMinutes: number;
  checkedInByName: string | null;
}

/** A booked student who has not come on that day. */
export interface AbsentStudent {
  studentId: string;
  studentName: string;
  admissionNo: number;
  phone: string;
  seatLabel: string;
  shiftName: string;
  startTime: string;
}

export interface AttendanceDay {
  date: string;
  branchId: string;
  visits: Visit[];
  /** Open visits (inside right now); only for today. */
  insideCount: number;
  absent: AbsentStudent[];
  /** Students with a seat on that day. */
  bookedCount: number;
}

export interface StudentAttendance {
  month: string;
  daysPresent: number;
  visits: Visit[];
  /** The open visit, if the student is inside now. */
  inside: Visit | null;
}

/** Check-in answer: the visit plus what the desk should know. */
export interface CheckInResult {
  visit: Visit;
  duePaise: number;
  overdue: boolean;
}

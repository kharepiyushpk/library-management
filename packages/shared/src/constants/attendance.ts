/** A student checking in this many minutes after the shift starts counts as late. */
export const LATE_AFTER_MINUTES = 15;

export const ATTENDANCE_VIEWS = ['present', 'absent', 'inside'] as const;
export type AttendanceView = (typeof ATTENDANCE_VIEWS)[number];

export const ATTENDANCE_VIEW_LABEL: Record<AttendanceView, string> = {
  inside: 'Inside now',
  present: 'Came today',
  absent: 'Absent',
};

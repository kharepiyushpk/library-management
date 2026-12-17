/** The reports the owner and managers can open and download. */
export const REPORT_KINDS = ['collection', 'dues', 'occupancy', 'attendance'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_LABEL: Record<ReportKind, string> = {
  collection: 'Collection',
  dues: 'Dues',
  occupancy: 'Seat occupancy',
  attendance: 'Attendance',
};

export const REPORT_DESCRIPTION: Record<ReportKind, string> = {
  collection: 'Every payment received in the period, with totals by mode.',
  dues: 'Every unpaid or part-paid invoice today, oldest first.',
  occupancy: 'Seats booked and free in each shift on a day.',
  attendance: 'Days present, late arrivals and hours per student in the period.',
};

/** Reports with a period (from–to); the others are for one day. */
export const REPORT_HAS_PERIOD: Record<ReportKind, boolean> = {
  collection: true,
  dues: false,
  occupancy: false,
  attendance: true,
};

/** The longest period a report covers. */
export const MAX_REPORT_DAYS = 366;
/** Rows a report returns at most (the summary still counts everything). */
export const MAX_REPORT_ROWS = 10_000;

/** Students in one Excel import at most. */
export const MAX_IMPORT_ROWS = 1000;

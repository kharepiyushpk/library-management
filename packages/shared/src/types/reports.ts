import type { ReportKind } from '../constants/reports.js';

/** How a column's values are shown: money is paise, dates "YYYY-MM-DD". */
export type ReportColumnType = 'text' | 'number' | 'money' | 'date' | 'percent';

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportColumnType;
}

export type ReportCell = string | number | null;

/** Every report has the same shape, so one table view and one Excel writer serve all of them. */
export interface Report {
  kind: ReportKind;
  title: string;
  libraryName: string;
  /** "All branches" or the branch name. */
  branchName: string;
  from: string;
  to: string;
  generatedAt: string;
  /** Headline numbers above the table. */
  summary: { label: string; value: ReportCell; type: ReportColumnType }[];
  columns: ReportColumn[];
  rows: Record<string, ReportCell>[];
  /** Sums of the money and number columns that add up. */
  totals: Record<string, number>;
  /** True when there were more than MAX_REPORT_ROWS rows. */
  truncated: boolean;
}

/** One row of an Excel import that could not be used, and why. */
export interface ImportProblem {
  /** Row number in the sheet (the header is row 1). */
  row: number;
  messages: string[];
}

export interface ImportResult {
  /** True when the file was only checked (nothing saved). */
  dryRun: boolean;
  total: number;
  imported: number;
  /** Rows skipped because a student with that mobile is already in the branch. */
  duplicates: number;
  problems: ImportProblem[];
}

/** One library as the platform admin sees it. */
export interface AdminLibrary {
  id: string;
  name: string;
  status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  ownerPhone: string | null;
  branches: number;
  students: number;
  activeStudents: number;
  staff: number;
  lastPaymentOn: string | null;
  messagesThisMonth: number;
}

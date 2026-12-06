import type {
  InvoiceLineKind,
  InvoiceStatus,
  PaymentMode,
  PaymentState,
} from '../constants/fees.js';

export interface InvoiceLine {
  id: string;
  kind: InvoiceLineKind;
  description: string;
  /** Negative for a discount. */
  amountPaise: number;
  createdAt: string;
}

export interface Payment {
  id: string;
  receiptNo: number;
  invoiceId: string;
  invoiceNo: number;
  studentId: string;
  studentName: string;
  admissionNo: number;
  branchId: string;
  amountPaise: number;
  mode: PaymentMode;
  reference: string | null;
  note: string | null;
  paidOn: string;
  receivedByName: string | null;
  voided: boolean;
  voidReason: string | null;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNo: number;
  branchId: string;
  studentId: string;
  bookingId: string | null;
  issueDate: string;
  dueDate: string;
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
  status: InvoiceStatus;
  state: PaymentState;
  voidReason: string | null;
  lines: InvoiceLine[];
  payments: Payment[];
}

/** A student's whole fee position. */
export interface StudentFees {
  duePaise: number;
  /** Earliest unpaid due date, else the renewal date (day after the last booked day). */
  nextDueDate: string | null;
  invoices: Invoice[];
  /** Bookings that started a plan period but have no invoice (booked before fees existed). */
  uninvoicedBookingIds: string[];
}

export interface DueItem {
  invoiceId: string;
  invoiceNo: number;
  studentId: string;
  studentName: string;
  admissionNo: number;
  phone: string;
  branchName: string;
  dueDate: string;
  daysOverdue: number;
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
}

export interface DuePage {
  items: DueItem[];
  total: number;
  /** Sum of what is due across every page. */
  duePaise: number;
  page: number;
  pageSize: number;
}

export interface PaymentPage {
  items: Payment[];
  total: number;
  /** Collected in the range (voided payments left out), overall and per mode. */
  collectedPaise: number;
  byMode: Partial<Record<PaymentMode, number>>;
  from: string;
  to: string;
  page: number;
  pageSize: number;
}

export interface Receipt {
  payment: Payment;
  invoice: Pick<
    Invoice,
    'invoiceNo' | 'issueDate' | 'dueDate' | 'totalPaise' | 'paidPaise' | 'duePaise' | 'lines'
  >;
  student: { name: string; admissionNo: number; phone: string };
  branch: {
    name: string;
    address: string | null;
    city: string | null;
    phone: string | null;
    gstin: string | null;
  };
  libraryName: string;
}

export interface ActivityEntry {
  id: string;
  branchId: string | null;
  branchName: string | null;
  actorName: string | null;
  action: string;
  summary: string;
  createdAt: string;
}

export interface ActivityPage {
  items: ActivityEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface FeeSettings {
  managerDiscountLimitPaise: number;
}

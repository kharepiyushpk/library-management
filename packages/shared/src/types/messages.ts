import type {
  MessageChannel,
  MessageKind,
  MessageLanguage,
  MessageStatus,
} from '../constants/messages.js';

export interface MessagingSettings {
  remindersOn: boolean;
  language: MessageLanguage;
  /** Hour of the day, India time. */
  sendHour: number;
  feeDaysBefore: number[];
  feeDaysAfter: number[];
  expiryDaysBefore: number[];
  welcomeOn: boolean;
  receiptOn: boolean;
  /** "live" sends through WhatsApp; "log" / "memory" only record the message (development, tests). */
  driver: 'live' | 'log' | 'memory';
}

export interface MessageEntry {
  id: string;
  branchId: string | null;
  studentId: string | null;
  studentName: string | null;
  kind: MessageKind;
  channel: MessageChannel;
  language: MessageLanguage;
  to: string;
  body: string;
  status: MessageStatus;
  error: string | null;
  attempts: number;
  /** null = sent automatically. */
  sentByName: string | null;
  createdAt: string;
  sentAt: string | null;
}

export interface MessagePage {
  items: MessageEntry[];
  total: number;
  page: number;
  pageSize: number;
  /** Counts for the page header: today's messages by status. */
  today: Record<MessageStatus, number>;
}

/** What a notice or a manual reminder run queued. */
export interface MessagesQueued {
  queued: number;
  /** Students skipped: messages turned off, or already reminded. */
  skipped: number;
}

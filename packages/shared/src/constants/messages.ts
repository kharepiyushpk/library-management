export const MESSAGE_KINDS = [
  'FEE_DUE_SOON',
  'FEE_DUE_TODAY',
  'FEE_OVERDUE',
  'PLAN_EXPIRY',
  'WELCOME',
  'RECEIPT',
  'NOTICE',
] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const MESSAGE_KIND_LABEL: Record<MessageKind, string> = {
  FEE_DUE_SOON: 'Fee due soon',
  FEE_DUE_TODAY: 'Fee due today',
  FEE_OVERDUE: 'Fee overdue',
  PLAN_EXPIRY: 'Plan ending',
  WELCOME: 'Welcome',
  RECEIPT: 'Payment receipt',
  NOTICE: 'Notice',
};

export const MESSAGE_STATUSES = ['QUEUED', 'SENT', 'FAILED', 'SKIPPED'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const MESSAGE_STATUS_LABEL: Record<MessageStatus, string> = {
  QUEUED: 'Queued',
  SENT: 'Sent',
  FAILED: 'Failed',
  SKIPPED: 'Skipped',
};

export const MESSAGE_CHANNELS = ['WHATSAPP', 'SMS'] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];

export const MESSAGE_LANGUAGES = ['EN', 'HI'] as const;
export type MessageLanguage = (typeof MESSAGE_LANGUAGES)[number];

export const MESSAGE_LANGUAGE_LABEL: Record<MessageLanguage, string> = {
  EN: 'English',
  HI: 'हिन्दी (Hindi)',
};

/** Who a notice goes to. */
export const NOTICE_AUDIENCES = ['active', 'dues', 'shift'] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCES)[number];

export const NOTICE_AUDIENCE_LABEL: Record<NoticeAudience, string> = {
  active: 'All students with a seat',
  dues: 'Students with fees due',
  shift: 'Students of one shift',
};

/**
 * WhatsApp message templates. Business-started WhatsApp messages must use templates approved by
 * Meta, created with exactly these names, languages ("en", "hi") and {{1}}, {{2}} … variables.
 * The same text is shown in the message log.
 */
export const MESSAGE_TEMPLATES: Record<
  MessageKind,
  { name: string; params: string[]; text: Record<MessageLanguage, string> }
> = {
  FEE_DUE_SOON: {
    name: 'libms_fee_due_soon',
    params: ['student name', 'amount', 'library', 'due date'],
    text: {
      EN: 'Hello {{1}}, your fee of {{2}} at {{3}} is due on {{4}}. Please pay on time to keep your seat.',
      HI: 'नमस्ते {{1}}, {{3}} में आपकी फीस {{2}} की अंतिम तिथि {{4}} है। सीट बनाए रखने के लिए कृपया समय पर भुगतान करें।',
    },
  },
  FEE_DUE_TODAY: {
    name: 'libms_fee_due_today',
    params: ['student name', 'amount', 'library'],
    text: {
      EN: 'Hello {{1}}, your fee of {{2}} at {{3}} is due today. Please pay at the desk or by UPI.',
      HI: 'नमस्ते {{1}}, {{3}} में आपकी फीस {{2}} आज देय है। कृपया काउंटर पर या UPI से भुगतान करें।',
    },
  },
  FEE_OVERDUE: {
    name: 'libms_fee_overdue',
    params: ['student name', 'amount', 'library', 'due date', 'days late'],
    text: {
      EN: 'Hello {{1}}, your fee of {{2}} at {{3}} was due on {{4}} ({{5}} days ago). Please pay today to keep your seat.',
      HI: 'नमस्ते {{1}}, {{3}} में आपकी फीस {{2}} {{4}} को देय थी ({{5}} दिन पहले)। सीट बनाए रखने के लिए कृपया आज ही भुगतान करें।',
    },
  },
  PLAN_EXPIRY: {
    name: 'libms_plan_expiry',
    params: ['student name', 'plan', 'library', 'seat', 'end date'],
    text: {
      EN: 'Hello {{1}}, your plan "{{2}}" at {{3}} (seat {{4}}) ends on {{5}}. Renew at the desk to keep your seat.',
      HI: 'नमस्ते {{1}}, {{3}} में आपका प्लान "{{2}}" (सीट {{4}}) {{5}} को समाप्त हो रहा है। सीट बनाए रखने के लिए काउंटर पर रिन्यू करें।',
    },
  },
  WELCOME: {
    name: 'libms_welcome',
    params: ['student name', 'library', 'admission no.', 'seat and shift'],
    text: {
      EN: 'Welcome to {{2}}, {{1}}! Your admission number is {{3}}. Seat: {{4}}. All the best for your studies.',
      HI: '{{2}} में आपका स्वागत है, {{1}}! आपका एडमिशन नंबर {{3}} है। सीट: {{4}}। पढ़ाई के लिए शुभकामनाएँ।',
    },
  },
  RECEIPT: {
    name: 'libms_receipt',
    params: ['student name', 'amount', 'mode', 'library', 'receipt no.', 'balance due'],
    text: {
      EN: 'Hello {{1}}, we have received {{2}} by {{3}} at {{4}}. Receipt {{5}}. Balance due: {{6}}. Thank you!',
      HI: 'नमस्ते {{1}}, {{4}} को {{3}} द्वारा {{2}} प्राप्त हुए। रसीद {{5}}। बकाया: {{6}}। धन्यवाद!',
    },
  },
  NOTICE: {
    name: 'libms_notice',
    params: ['library', 'notice'],
    text: {
      EN: 'Notice from {{1}}: {{2}}',
      HI: '{{1}} की सूचना: {{2}}',
    },
  },
};

/** The most days before / after a date a reminder can be set for. */
export const MAX_REMINDER_DAYS = 30;
/** Notices are short; WhatsApp caps a template variable at about 1,000 characters. */
export const NOTICE_MAX_LENGTH = 500;

/** Reminders go out from the library's send hour; a run missed (server asleep) catches up until 9 pm. */
export const EARLIEST_SEND_HOUR = 6;
export const LATEST_SEND_HOUR = 21;

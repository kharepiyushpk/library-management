import {
  MESSAGE_KINDS,
  MESSAGE_TEMPLATES,
  formatMinutes,
  messagingSettingsSchema,
  noticeSchema,
  renderMessage,
  studentAttendanceQuerySchema,
} from '@libms/shared';
import { indiaMinuteOf, lateBy } from '../../apps/api/src/modules/attendance/attendance.service.js';
import {
  PermanentSendError,
  WhatsAppCloudSender,
} from '../../apps/api/src/modules/messaging/senders.js';

const uuid = '0b9f3c1e-8d2a-4c7b-9e1f-2a3b4c5d6e7f';

describe('Sprint 5 · message templates', () => {
  it('fills {{1}}, {{2}} … in order, in English and Hindi', () => {
    const params = ['Riya', '₹600', 'Gyan Library', '9 Dec 2026'];
    expect(renderMessage('FEE_DUE_SOON', 'EN', params)).toBe(
      'Hello Riya, your fee of ₹600 at Gyan Library is due on 9 Dec 2026. Please pay on time to keep your seat.',
    );
    expect(renderMessage('FEE_DUE_SOON', 'HI', params)).toContain('नमस्ते Riya');
    expect(renderMessage('FEE_DUE_SOON', 'HI', params)).toContain('9 Dec 2026');
  });

  it('every template uses exactly the variables it lists, in both languages', () => {
    for (const kind of MESSAGE_KINDS) {
      const { params, text, name } = MESSAGE_TEMPLATES[kind];
      expect(name).toMatch(/^libms_[a-z_]+$/);
      for (const language of ['EN', 'HI'] as const) {
        const used = [...text[language].matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
        expect(new Set(used)).toEqual(new Set(params.map((_, i) => i + 1)));
      }
    }
  });
});

describe('Sprint 5 · settings and notice schemas', () => {
  const base = {
    remindersOn: 'on',
    language: 'EN',
    sendHour: '9',
    feeDaysBefore: '3, 1, 0',
    feeDaysAfter: '1 3 7',
    expiryDaysBefore: '',
    welcomeOn: 'false',
    receiptOn: 'true',
  };

  it('reads day lists from a form: repeats dropped, largest first, empty allowed', () => {
    const parsed = messagingSettingsSchema.parse({ ...base, feeDaysBefore: '0, 3, 3, 1' });
    expect(parsed).toMatchObject({
      remindersOn: true,
      sendHour: 9,
      feeDaysBefore: [3, 1, 0],
      feeDaysAfter: [7, 3, 1],
      expiryDaysBefore: [],
      welcomeOn: false,
    });
  });

  it('refuses bad days, hours and too many reminders', () => {
    expect(messagingSettingsSchema.safeParse({ ...base, feeDaysAfter: '0' }).success).toBe(false);
    expect(messagingSettingsSchema.safeParse({ ...base, feeDaysBefore: '31' }).success).toBe(false);
    expect(messagingSettingsSchema.safeParse({ ...base, feeDaysBefore: '1.5' }).success).toBe(
      false,
    );
    expect(
      messagingSettingsSchema.safeParse({ ...base, feeDaysBefore: '6 5 4 3 2 1' }).success,
    ).toBe(false);
    expect(messagingSettingsSchema.safeParse({ ...base, sendHour: '22' }).success).toBe(false);
    expect(messagingSettingsSchema.safeParse({ ...base, language: 'FR' }).success).toBe(false);
  });

  it('needs a shift for a shift notice and flattens new lines', () => {
    const notice = { branchId: uuid, audience: 'shift', text: 'Closed\n\non   Sunday' };
    expect(noticeSchema.safeParse(notice).success).toBe(false);
    expect(noticeSchema.parse({ ...notice, shiftId: uuid }).text).toBe('Closed on Sunday');
    expect(noticeSchema.safeParse({ ...notice, audience: 'active', text: 'Hi' }).success).toBe(
      false,
    );
    expect(
      noticeSchema.safeParse({ ...notice, audience: 'active', text: 'x'.repeat(501) }).success,
    ).toBe(false);
  });

  it('takes a month like 2026-12', () => {
    expect(studentAttendanceQuerySchema.parse({ month: '2026-12' }).month).toBe('2026-12');
    expect(studentAttendanceQuerySchema.safeParse({ month: '2026-13' }).success).toBe(false);
    expect(studentAttendanceQuerySchema.parse({ month: '' }).month).toBeUndefined();
  });
});

describe('Sprint 5 · late check-ins', () => {
  const morning = { startMinute: 6 * 60, endMinute: 12 * 60 };

  it('reads the time of day in India', () => {
    // 01:00 UTC = 06:30 in India.
    expect(indiaMinuteOf(new Date('2026-12-06T01:00:00Z'))).toBe(6 * 60 + 30);
    // 20:00 UTC = 01:30 the next day in India.
    expect(indiaMinuteOf(new Date('2026-12-06T20:00:00Z'))).toBe(90);
  });

  it('counts minutes late only after the 15-minute grace, within the shift', () => {
    expect(lateBy(6 * 60 + 10, morning)).toBe(0);
    expect(lateBy(6 * 60 + 15, morning)).toBe(0);
    expect(lateBy(6 * 60 + 40, morning)).toBe(40);
    expect(lateBy(5 * 60 + 50, morning)).toBe(0); // early
    expect(lateBy(13 * 60, morning)).toBe(0); // after the shift
    expect(lateBy(23 * 60, { startMinute: 22 * 60, endMinute: 6 * 60 })).toBe(0); // overnight
  });
});

describe('Sprint 5 · WhatsApp Cloud API sender', () => {
  const message = {
    id: 'm1',
    channel: 'WHATSAPP' as const,
    to: '+919876543210',
    language: 'HI' as const,
    template: 'libms_fee_due_today',
    params: ['Riya', '₹600', 'Gyan Library'],
    body: '…',
  };
  const sender = new WhatsAppCloudSender('token-123', '555', 'v27.0');

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts a template message with the values as body parameters', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(sender.send(message)).resolves.toEqual({ providerMessageId: 'wamid.1' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://graph.facebook.com/v27.0/555/messages');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token-123' });
    expect(JSON.parse(init.body as string)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '+919876543210',
      type: 'template',
      template: {
        name: 'libms_fee_due_today',
        language: { code: 'hi' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Riya' },
              { type: 'text', text: '₹600' },
              { type: 'text', text: 'Gyan Library' },
            ],
          },
        ],
      },
    });
  });

  it('gives up on 4xx (bad number, unknown template) but retries 5xx and 429', async () => {
    const reply = (status: number) =>
      // A new response each call: a body can be read only once.
      vi.fn().mockImplementation(
        async () =>
          new Response(JSON.stringify({ error: { message: 'Template name does not exist' } }), {
            status,
          }),
      );
    vi.stubGlobal('fetch', reply(400));
    await expect(sender.send(message)).rejects.toBeInstanceOf(PermanentSendError);
    await expect(sender.send(message)).rejects.toThrow('WhatsApp: Template name does not exist');
    vi.stubGlobal('fetch', reply(503));
    const error = await sender.send(message).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(PermanentSendError);
    vi.stubGlobal('fetch', reply(429));
    expect(await sender.send(message).catch((e: unknown) => e)).not.toBeInstanceOf(
      PermanentSendError,
    );
  });

  it('does not send SMS (no DLT provider yet)', async () => {
    await expect(sender.send({ ...message, channel: 'SMS' })).rejects.toBeInstanceOf(
      PermanentSendError,
    );
  });
});

describe('Sprint 5 · late arrival text', () => {
  it('shows minutes, then hours and minutes', () => {
    expect(formatMinutes(25)).toBe('25 min');
    expect(formatMinutes(60)).toBe('1 hr');
    expect(formatMinutes(1352)).toBe('22 hr 32 min');
  });
});

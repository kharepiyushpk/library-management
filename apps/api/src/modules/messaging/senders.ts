import { Logger } from '@nestjs/common';
import type { MessageChannel, MessageLanguage } from '@libms/shared';

export interface OutgoingMessage {
  id: string;
  channel: MessageChannel;
  to: string;
  language: MessageLanguage;
  template: string;
  params: string[];
  body: string;
}

/** A failure that will not go away by trying again (bad number, template not approved, not set up). */
export class PermanentSendError extends Error {}

export interface MessageSender {
  send(message: OutgoingMessage): Promise<{ providerMessageId?: string }>;
}

export const MESSAGE_SENDER = Symbol('MESSAGE_SENDER');

/** Development: the message only goes to the log. */
export class LogSender implements MessageSender {
  private readonly logger = new Logger('Messages');

  async send(message: OutgoingMessage) {
    this.logger.log(`${message.channel} to ${message.to}: ${message.body}`);
    return {};
  }
}

/** Tests: keeps what was sent. */
export class MemorySender implements MessageSender {
  readonly sent: OutgoingMessage[] = [];

  async send(message: OutgoingMessage) {
    this.sent.push(message);
    return { providerMessageId: `memory-${this.sent.length}` };
  }
}

interface GraphError {
  error?: { message?: string; code?: number };
}

/**
 * WhatsApp Cloud API (Meta): a template message with the values as body parameters
 * (POST https://graph.facebook.com/{version}/{phone number id}/messages).
 * SMS needs a DLT-registered provider, which is not set up yet.
 */
export class WhatsAppCloudSender implements MessageSender {
  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
    private readonly version: string,
  ) {}

  async send(message: OutgoingMessage) {
    if (message.channel !== 'WHATSAPP')
      throw new PermanentSendError('SMS sending is not set up yet');
    const response = await fetch(
      `https://graph.facebook.com/${this.version}/${this.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: message.to,
          type: 'template',
          template: {
            name: message.template,
            language: { code: message.language === 'HI' ? 'hi' : 'en' },
            components: [
              {
                type: 'body',
                parameters: message.params.map((text) => ({
                  type: 'text',
                  text,
                })),
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    const data = (await response.json().catch(() => ({}))) as GraphError & {
      messages?: { id?: string }[];
    };
    if (!response.ok) {
      const reason = `WhatsApp: ${data.error?.message ?? `HTTP ${response.status}`}`;
      // 4xx (bad number, unknown template, bad token) will fail again; 429 and 5xx may pass later.
      if (response.status < 500 && response.status !== 429)
        throw new PermanentSendError(reason);
      throw new Error(reason);
    }
    return { providerMessageId: data.messages?.[0]?.id };
  }
}

import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { MESSAGES_QUEUE } from '../queue/queue.constants.js';
import { MessagingService } from './messaging.service.js';

/** Sends queued messages, a few at a time; a failed send is retried with growing gaps. */
@Processor(MESSAGES_QUEUE, { concurrency: 5 })
export class MessagesProcessor extends WorkerHost {
  constructor(private readonly messaging: MessagingService) {
    super();
  }

  async process(job: Job<{ messageId: string }>): Promise<void> {
    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    await this.messaging.deliver(job.data.messageId, lastAttempt);
  }
}

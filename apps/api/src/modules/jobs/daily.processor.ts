import { Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import { todayInIndia } from '@libms/shared';
import { AttendanceService } from '../attendance/attendance.service.js';
import { MessagingService } from '../messaging/messaging.service.js';
import { DAILY_QUEUE, INDIA_TZ } from '../queue/queue.constants.js';

/**
 * Scheduled work, run by BullMQ job schedulers: each tick becomes one job, which only one worker
 * takes, so running several API servers never sends reminders twice.
 * - every hour: the reminders of libraries whose send hour it is, and re-queue stuck messages
 * - 00:15 India time: close the visits nobody checked out
 */
@Processor(DAILY_QUEUE)
export class DailyProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(DailyProcessor.name);

  constructor(
    @InjectQueue(DAILY_QUEUE) private readonly queue: Queue,
    private readonly messaging: MessagingService,
    private readonly attendance: AttendanceService,
  ) {
    super();
  }

  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'hourly-reminders',
      { pattern: '0 * * * *', tz: INDIA_TZ },
      { name: 'reminders' },
    );
    await this.queue.upsertJobScheduler(
      'nightly-close-visits',
      { pattern: '15 0 * * *', tz: INDIA_TZ },
      { name: 'close-visits' },
    );
  }

  /** The ids of the schedulers on the queue (for checks and tests). */
  async schedulerIds(): Promise<string[]> {
    return (await this.queue.getJobSchedulers()).map((j) => j.key);
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case 'reminders':
        return this.reminders(job.timestamp);
      case 'close-visits': {
        const closed = await this.attendance.closeOpenVisits();
        return { closed };
      }
      default:
        this.logger.warn(`Unknown job ${job.name}`);
        return null;
    }
  }

  private async reminders(firedAt: number) {
    // The hour the tick was planned for (India time), not when a busy worker picked it up.
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        hourCycle: 'h23',
        timeZone: INDIA_TZ,
      }).format(new Date(firedAt + 5 * 60_000)),
    );
    const today = todayInIndia();
    let queued = 0;
    for (const libraryId of await this.messaging.librariesDueAt(hour)) {
      try {
        queued += (await this.messaging.runReminders(libraryId, today)).queued;
      } catch (error) {
        this.logger.error(`Reminders failed for library ${libraryId}`, error);
      }
    }
    const requeued = await this.messaging.requeueStale();
    return { hour, queued, requeued };
  }
}

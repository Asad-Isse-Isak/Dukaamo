import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { BackgroundJobStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const SYSTEM_TASKS_QUEUE = 'system-tasks';

export type SystemTaskPayload = {
  taskType: 'health-heartbeat' | 'cleanup-check';
  correlationId?: string;
  metadata?: Record<string, unknown>;
};

@Processor(SYSTEM_TASKS_QUEUE)
export class SystemTasksProcessor extends WorkerHost {
  private readonly logger = new Logger(SystemTasksProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<SystemTaskPayload>): Promise<{ processedAt: string }> {
    const jobId = String(job.id ?? 'unknown');
    await this.prisma.backgroundJobRecord
      .updateMany({
        where: { queueName: SYSTEM_TASKS_QUEUE, jobId },
        data: {
          status: BackgroundJobStatus.ACTIVE,
          attempts: job.attemptsMade + 1,
          startedAt: new Date(),
        },
      })
      .catch(() => undefined);

    try {
      const result = { processedAt: new Date().toISOString() };
      await this.prisma.backgroundJobRecord
        .updateMany({
          where: { queueName: SYSTEM_TASKS_QUEUE, jobId },
          data: {
            status: BackgroundJobStatus.COMPLETED,
            result: result as Prisma.InputJsonValue,
            completedAt: new Date(),
          },
        })
        .catch(() => undefined);

      this.logger.log(
        JSON.stringify({
          event: 'system_task_completed',
          jobId,
          taskType: job.data.taskType,
          correlationId: job.data.correlationId ?? null,
        }),
      );
      return result;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown worker error';
      await this.prisma.backgroundJobRecord
        .updateMany({
          where: { queueName: SYSTEM_TASKS_QUEUE, jobId },
          data: {
            status: BackgroundJobStatus.FAILED,
            errorMessage: reason,
          },
        })
        .catch(() => undefined);
      throw error;
    }
  }
}

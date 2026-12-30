import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { BackgroundJobStatus, Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_TASKS_QUEUE, type SystemTaskPayload } from './system-tasks.processor';

@Injectable()
export class JobsService {
  constructor(
    @InjectQueue(SYSTEM_TASKS_QUEUE) private readonly systemQueue: Queue<SystemTaskPayload>,
    private readonly prisma: PrismaService,
  ) {}

  async enqueueSystemTask(payload: SystemTaskPayload): Promise<{ jobId: string; queueName: string }> {
    const job = await this.systemQueue.add(payload.taskType, payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });

    const jobId = String(job.id ?? 'unknown');
    await this.prisma.backgroundJobRecord
      .upsert({
        where: { queueName_jobId: { queueName: SYSTEM_TASKS_QUEUE, jobId } },
        update: {
          status: BackgroundJobStatus.QUEUED,
          correlationId: payload.correlationId ?? null,
        },
        create: {
          queueName: SYSTEM_TASKS_QUEUE,
          jobName: payload.taskType,
          jobId,
          status: BackgroundJobStatus.QUEUED,
          payload: payload as Prisma.InputJsonValue,
          correlationId: payload.correlationId ?? null,
        },
      })
      .catch(() => undefined);

    return { jobId, queueName: SYSTEM_TASKS_QUEUE };
  }
}

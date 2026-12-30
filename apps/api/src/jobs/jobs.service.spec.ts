import { BackgroundJobStatus } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import type { PrismaService } from '../prisma/prisma.service';
import { JobsService } from './jobs.service';
import {
  SYSTEM_TASKS_QUEUE,
  SystemTasksProcessor,
  type SystemTaskPayload,
} from './system-tasks.processor';

describe('JobsService & SystemTasksProcessor', () => {
  it('enqueues BullMQ job with retry/backoff and records QUEUED state', async () => {
    const add = jest.fn().mockResolvedValue({ id: 'job-42' });
    const upsert = jest.fn().mockResolvedValue({});

    const service = new JobsService(
      { add } as unknown as Queue<SystemTaskPayload>,
      { backgroundJobRecord: { upsert } } as unknown as PrismaService,
    );

    const result = await service.enqueueSystemTask({
      taskType: 'health-heartbeat',
      correlationId: 'corr-999',
    });

    expect(result).toEqual({ jobId: 'job-42', queueName: SYSTEM_TASKS_QUEUE });
    expect(add).toHaveBeenCalledWith(
      'health-heartbeat',
      { taskType: 'health-heartbeat', correlationId: 'corr-999' },
      expect.objectContaining({
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
      }),
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          queueName: SYSTEM_TASKS_QUEUE,
          jobId: 'job-42',
          status: BackgroundJobStatus.QUEUED,
        }),
      }),
    );
  });

  it('processes queued job and updates BackgroundJobRecord to COMPLETED', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const processor = new SystemTasksProcessor({
      backgroundJobRecord: { updateMany },
    } as unknown as PrismaService);

    const result = await processor.process({
      id: 'job-42',
      attemptsMade: 0,
      data: { taskType: 'cleanup-check', correlationId: 'corr-111' },
    } as unknown as Job<SystemTaskPayload>);

    expect(result.processedAt).toBeTruthy();
    expect(updateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ data: expect.objectContaining({ status: BackgroundJobStatus.ACTIVE }) }),
    );
    expect(updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ data: expect.objectContaining({ status: BackgroundJobStatus.COMPLETED }) }),
    );
  });
});

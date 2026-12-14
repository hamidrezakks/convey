import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getProviderSendQueue, getProviderWebhookQueue } from '../src/queues/provider-queues';
import { DEFAULT_QUEUE_JOB_OPTIONS, dispatchHighQueue, webhookIngestQueue } from '../src/queues/queue-definitions';

describe('Queue retention & canonical index hardening', () => {
  test('core and provider BullMQ queues apply bounded removeOnComplete and removeOnFail defaults', () => {
    expect(DEFAULT_QUEUE_JOB_OPTIONS.removeOnComplete).toEqual({ age: 3600, count: 10_000 });
    expect(DEFAULT_QUEUE_JOB_OPTIONS.removeOnFail).toEqual({ age: 604_800, count: 50_000 });

    expect(dispatchHighQueue.opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
    expect(webhookIngestQueue.opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
    expect(getProviderSendQueue('ses').opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);
    expect(getProviderWebhookQueue('ses').opts.defaultJobOptions).toMatchObject(DEFAULT_QUEUE_JOB_OPTIONS);

    const outboxRelaySource = readFileSync(
      join(import.meta.dir, '../src/queues/workers/outbox-relay.worker.ts'),
      'utf8',
    );
    const cascadeSource = readFileSync(join(import.meta.dir, '../src/modules/messaging/cascade-manager.ts'), 'utf8');
    expect(outboxRelaySource).not.toContain('removeOnFail: false');
    expect(outboxRelaySource).toContain('DEFAULT_QUEUE_JOB_OPTIONS.removeOnComplete');
    expect(outboxRelaySource).toContain('DEFAULT_QUEUE_JOB_OPTIONS.removeOnFail');
    expect(cascadeSource).not.toContain('removeOnFail: false');
    expect(cascadeSource).not.toContain('removeOnComplete: true');
    expect(cascadeSource).toContain('DEFAULT_QUEUE_JOB_OPTIONS.removeOnComplete');
    expect(cascadeSource).toContain('DEFAULT_QUEUE_JOB_OPTIONS.removeOnFail');
  });

  test('canonical migrations define scheduled and shard-leading outbox partial indexes', () => {
    const migrationsDir = join(import.meta.dir, '../src/db/migrations');
    const messagesSql = readFileSync(join(migrationsDir, '0009_messages.sql'), 'utf8');
    const outboxSql = readFileSync(join(migrationsDir, '0012_outbox.sql'), 'utf8');

    expect(messagesSql).toContain("ON messages (state, scheduled_at) WHERE state = 'scheduled'");
    expect(messagesSql).not.toContain(
      "idx_messages_state_scheduled ON messages (state, scheduled_at) WHERE state = 'accepted'",
    );

    expect(outboxSql).toContain("ON outbox (shard_id, available_at) WHERE state = 'pending'");
    expect(outboxSql).toContain("ON outbox (shard_id, locked_at) WHERE state = 'processing'");
  });

  test('DragonflyDB compose configs disable cache_mode, set maxmemory, allow undeclared Lua keys, and pin image tag', () => {
    const repoRoot = join(import.meta.dir, '../../..');
    for (const file of ['docker-compose.yml', 'docker-compose.resources.yml']) {
      const yaml = readFileSync(join(repoRoot, file), 'utf8');
      expect(yaml).not.toContain('--cache_mode=true');
      expect(yaml).not.toContain('dragonfly:latest');
      expect(yaml).toContain('${DRAGONFLY_IMAGE:-docker.dragonflydb.io/dragonflydb/dragonfly:v1.40.1}');
      expect(yaml).toContain('--maxmemory=${DRAGONFLY_MAXMEMORY:-1gb}');
      expect(yaml).toContain('--default_lua_flags=allow-undeclared-keys');
    }
  });
});

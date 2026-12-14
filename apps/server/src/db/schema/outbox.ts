import { sql } from 'drizzle-orm';
import { index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { MessagePriority } from '../../modules/messaging/messaging.types';

export interface OutboxPayload {
  readonly publicId?: string;
  readonly priority?: MessagePriority | string;
  readonly shardIndex?: number;
  readonly [key: string]: unknown;
}

export const outbox = pgTable(
  'outbox',
  {
    id: text('id').primaryKey(),
    messageId: text('message_id').notNull(),
    shardId: integer('shard_id').notNull().default(0),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<OutboxPayload>().notNull(),
    state: text('state').notNull().default('pending'), // pending, locked, processed, failed
    availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
    attempts: integer('attempts').notNull().default(0),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_outbox_pending_relay').on(table.shardId, table.availableAt).where(sql`${table.state} = 'pending'`),
    index('idx_outbox_processed_cutoff').on(table.state, table.processedAt),
    index('idx_outbox_processing_lease').on(table.shardId, table.lockedAt).where(sql`${table.state} = 'processing'`),
  ],
);

export type OutboxRecord = typeof outbox.$inferSelect;
export type NewOutboxRecord = typeof outbox.$inferInsert;

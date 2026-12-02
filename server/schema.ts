import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const master = pgTable('master', {
  singleton: boolean().primaryKey().default(true),
  codeHash: text('code_hash').notNull(),
  attempts: integer().notNull().default(0),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull().defaultNow()
}, table => [check('single_master', sql`${table.singleton} = true`)]);

export const sessions = pgTable('master_session', {
  tokenHash: text('token_hash').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
});

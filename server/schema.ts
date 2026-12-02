import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, integer, primaryKey, uuid, unique, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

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

export const parties = pgTable('party', {
  id: uuid().primaryKey(),
  name: text().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const characters = pgTable('character', {
  id: uuid().primaryKey(),
  partyId: uuid('party_id').notNull().references(() => parties.id),
  number: text().notNull(),
  trait1: text().notNull().default(''),
  trait2: text().notNull().default(''),
  codeHash: text('code_hash'),
  codeBox: text('code_box'),
  version: integer().notNull().default(1)
}, t => [
  unique('character_party_number').on(t.partyId, t.number),
  unique().on(t.partyId, t.id)
]);

export const memories = pgTable('memory', {
  id: uuid().primaryKey(),
  characterId: uuid('character_id').notNull().references(() => characters.id),
  kind: text({ enum: ['free', 'item'] }).notNull(),
  name: text().notNull(),
  hint: text().notNull(),
  body: text().notNull(),
  itemNumber: text('item_number'),
  pinHash: text('pin_hash'),
  version: integer().notNull().default(1)
}, t => [
  check('memory_item_fields', sql`(${t.kind} = 'free' and ${t.itemNumber} is null and ${t.pinHash} is null) or
    (${t.kind} = 'item' and ${t.itemNumber} is not null and ${t.pinHash} is not null)`)
]);

export const scenes = pgTable('scene', {
  id: uuid().primaryKey(),
  partyId: uuid('party_id').notNull().references(() => parties.id),
  name: text().notNull(),
  openedAt: timestamp('opened_at', { withTimezone: true }),
  version: integer().notNull().default(1)
}, t => [unique().on(t.partyId, t.id)]);

export const sceneMembers = pgTable('scene_member', {
  partyId: uuid('party_id').notNull(),
  sceneId: uuid('scene_id').notNull(),
  characterId: uuid('character_id').notNull(),
  hint: text().notNull(),
  body: text().notNull()
}, t => [
  primaryKey({ columns: [t.sceneId, t.characterId] }),
  foreignKey({ columns: [t.partyId, t.sceneId], foreignColumns: [scenes.partyId, scenes.id] }),
  foreignKey({ columns: [t.partyId, t.characterId], foreignColumns: [characters.partyId, characters.id] })
]);

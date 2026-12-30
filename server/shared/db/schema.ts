import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, primaryKey, uuid, unique, uniqueIndex, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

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
  run: integer().notNull().default(1),
  pauseMinutes: integer('pause_minutes').notNull().default(5),
  completionMessage: text('completion_message').notNull().default('Вы восстановили всю свою память! Все воспоминания и события вашего персонажа открыты.'),
  openingWaitMessage: text('opening_wait_message').notNull().default('Кажется, твоя память ещё не работает так быстро. Сейчас ты не можешь вспомнить этот момент. Попробуй чуть позже.'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
}, table => [
  uniqueIndex('single_party').on(sql`(true)`),
  check('party_pause_minutes', sql`${table.pauseMinutes} between 0 and 60`)
]);

export const characters = pgTable('character', {
  id: uuid().primaryKey(),
  partyId: uuid('party_id').notNull().references(() => parties.id),
  number: text().notNull(),
  trait1: text().notNull().default(''),
  trait2: text().notNull().default(''),
  associationUrl1: text('association_url_1'),
  associationUrl2: text('association_url_2'),
  associationVersion: integer('association_version').notNull().default(1),
  codeHash: text('code_hash'),
  codeBox: text('code_box'),
  completionMessageRead: boolean('completion_message_read').notNull().default(false),
  lastMemoryOpenedAt: timestamp('last_memory_opened_at', { withTimezone: true }),
  baseMemoryId: uuid('base_memory_id'),
  baseFixed: boolean('base_fixed').notNull().default(false),
  version: integer().notNull().default(1)
}, t => [
  unique('character_party_number').on(t.partyId, t.number),
  unique().on(t.partyId, t.id)
]);

export const memories = pgTable('memory', {
  id: uuid().primaryKey(),
  characterId: uuid('character_id').notNull().references(() => characters.id),
  position: integer().notNull(),
  kind: text({ enum: ['free', 'item', 'music', 'confirmation'] }).notNull(),
  name: text().notNull(),
  hint: text().notNull(),
  confirmationPrompt: text('confirmation_prompt').notNull().default(''),
  body: text().notNull(),
  imageFile: text('image_file'),
  audioFile: text('audio_file'),
  trackUrl: text('track_url'),
  traitSlot: integer('trait_slot'),
  itemNumber: text('item_number'),
  pinHash: text('pin_hash'),
  pinBox: text('pin_box'),
  openedAt: timestamp('opened_at', { withTimezone: true }),
  playerOpenedAt: timestamp('player_opened_at', { withTimezone: true }),
  viewedAt: timestamp('viewed_at', { withTimezone: true }),
  pinAttempts: integer('pin_attempts').notNull().default(0),
  pinWindowStart: timestamp('pin_window_start', { withTimezone: true }),
  version: integer().notNull().default(1)
}, t => [
  unique('memory_character_trait').on(t.characterId, t.traitSlot),
  check('memory_music_fields', sql`(${t.kind} = 'music' and ${t.traitSlot} is not null and ${t.traitSlot} in (1, 2)) or
    (${t.kind} <> 'music' and ${t.traitSlot} is null and ${t.trackUrl} is null and ${t.audioFile} is null)`),
  check('memory_item_fields', sql`(${t.kind} in ('free', 'music', 'confirmation') and ${t.itemNumber} is null and ${t.pinHash} is null and ${t.pinBox} is null) or
    (${t.kind} = 'item' and ${t.itemNumber} is not null and ${t.pinHash} is not null)`),
  check('memory_confirmation_fields', sql`(${t.kind} in ('music', 'confirmation') and length(trim(${t.confirmationPrompt})) > 0) or
    (${t.kind} not in ('music', 'confirmation') and ${t.confirmationPrompt} = '')`)
]);

export const scenes = pgTable('scene', {
  id: uuid().primaryKey(),
  partyId: uuid('party_id').notNull().references(() => parties.id),
  name: text().notNull(),
  position: integer().notNull(),
  openedAt: timestamp('opened_at', { withTimezone: true }),
  version: integer().notNull().default(1)
}, t => [unique().on(t.partyId, t.id)]);

export const sceneMembers = pgTable('scene_member', {
  partyId: uuid('party_id').notNull(),
  sceneId: uuid('scene_id').notNull(),
  position: integer().notNull(),
  imageFile: text('image_file'),
  characterId: uuid('character_id').notNull(),
  hint: text().notNull(),
  body: text().notNull(),
  quality: text().notNull().default(''),
  openedAt: timestamp('opened_at', { withTimezone: true }),
  viewedAt: timestamp('viewed_at', { withTimezone: true }),
  version: integer().notNull().default(1)
}, t => [
  primaryKey({ columns: [t.sceneId, t.characterId] }),
  foreignKey({ columns: [t.partyId, t.sceneId], foreignColumns: [scenes.partyId, scenes.id] }),
  foreignKey({ columns: [t.partyId, t.characterId], foreignColumns: [characters.partyId, characters.id] })
]);

export const playerSessions = pgTable('player_session', {
  tokenHash: text('token_hash').primaryKey(),
  characterId: uuid('character_id').notNull().references(() => characters.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
}, t => [index('player_session_expiry').on(t.expiresAt)]);

export const playerAttempts = pgTable('player_attempt', {
  partyId: uuid('party_id').notNull().references(() => parties.id),
  number: text().notNull(),
  attempts: integer().notNull(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull().defaultNow()
}, t => [
  primaryKey({ columns: [t.partyId, t.number] }),
  index('player_attempt_window').on(t.windowStart)
]);

export const mediaFiles = pgTable('media_file', {
  key: text().primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  detachedAt: timestamp('detached_at', { withTimezone: true }),
  referencesCount: integer('references_count').notNull().default(0)
});

export const videoTasks = pgTable('video_task', {
  partyId: uuid('party_id').primaryKey().references(() => parties.id),
  sceneId: uuid('scene_id').references(() => scenes.id, { onDelete: 'set null' }),
  legacySceneId: uuid('legacy_scene_id').references(() => scenes.id, { onDelete: 'set null' }),
  manual: boolean().notNull().default(false),
  enabled: boolean().notNull(),
  title: text().notNull(),
  body: text().notNull(),
  locked: boolean().notNull().default(false)
});

export const videoReplies = pgTable('video_reply', {
  id: uuid().primaryKey(),
  partyId: uuid('party_id').notNull(),
  characterId: uuid('character_id').notNull(),
  run: integer().notNull(),
  status: text({ enum: ['uploading', 'queued', 'processing', 'failed', 'ready'] }).notNull(),
  sourceKey: text('source_key'),
  fileKey: text('file_key'),
  durationMs: integer('duration_ms'),
  error: text(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  viewedAt: timestamp('viewed_at', { withTimezone: true })
}, t => [
  unique('video_per_run').on(t.characterId, t.run),
  foreignKey({ columns: [t.partyId, t.characterId], foreignColumns: [characters.partyId, characters.id] }).onDelete('cascade'),
  check('video_status', sql`${t.status} in ('uploading','queued','processing','failed','ready')`)
]);

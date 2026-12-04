import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

if (!process.env.DATABASE_URL) throw new Error('Укажите DATABASE_URL.');
const removeTestDrafts = process.env.ASKOLDO_REMOVE_TEST_DRAFTS === '1';
const connection = postgres(process.env.DATABASE_URL, {
  connection: removeTestDrafts ? { options: '-c askoldo.remove_test_drafts=on' } : {}
});

try {
  await migrate(drizzle(connection), { migrationsFolder: './drizzle' });
  console.log('Миграции применены.');
} finally {
  await connection.end();
}

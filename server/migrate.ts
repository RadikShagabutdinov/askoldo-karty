import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { connection, db } from './shared/db';

try {
  await migrate(db, { migrationsFolder: './drizzle' });
  console.log('Миграции применены.');
} finally {
  await connection.end();
}

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

if (!process.env.DATABASE_URL) throw new Error('Укажите DATABASE_URL.');
export const connection = postgres(process.env.DATABASE_URL);
export const db = drizzle(connection);

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/shared/db/schema.ts',
  out: './drizzle'
});

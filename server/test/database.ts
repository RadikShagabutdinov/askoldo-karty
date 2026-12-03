import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';

export function startTestDatabase() {
  const directory = mkdtempSync('/tmp/askoldo-api-');
  const data = directory + '/data';
  try {
    execFileSync('initdb', ['-D', data, '-U', 'askoldo_test', '-A', 'trust', '--no-locale', '-E', 'UTF8'], { stdio: 'pipe' });
    execFileSync('pg_ctl', ['-D', data, '-l', directory + '/postgres.log', '-o', `-h '' -k ${directory} -p 5432`, '-w', 'start']);
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw new Error('Не удалось запустить временную PostgreSQL. Проверьте initdb и pg_ctl.', { cause: error });
  }

  process.env.MEDIA_DIR = directory + '/media';
  process.env.PGHOST = directory;
  process.env.PGPORT = '5432';
  process.env.PGUSERNAME = 'askoldo_test';
  process.env.DATABASE_URL = 'postgresql:///postgres?sslmode=disable&connect_timeout=5';
  process.env.PLAYER_CODE_KEY = randomBytes(32).toString('hex');

  return () => {
    execFileSync('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(directory, { recursive: true, force: true });
  };
}

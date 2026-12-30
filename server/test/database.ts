import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';

function startDockerDatabase() {
  const password = randomBytes(24).toString('hex');
  const id = execFileSync('docker', ['run', '--rm', '-d', '-p', '127.0.0.1::5432',
    '-e', 'POSTGRES_PASSWORD', '-e', 'POSTGRES_USER=askoldo_test', '-e', 'POSTGRES_DB=postgres',
    '-e', 'POSTGRES_INITDB_ARGS=--no-locale -E UTF8', 'postgres:16'],
  { encoding: 'utf8', env: { ...process.env, POSTGRES_PASSWORD: password } }).trim();
  const stop = () => { execFileSync('docker', ['stop', '-t', '2', id]); };
  try {
    const port = execFileSync('docker', ['port', id, '5432/tcp'], { encoding: 'utf8' }).trim().split(':').at(-1);
    execFileSync('docker', ['exec', id, 'sh', '-c',
      'until pg_isready -q -h 127.0.0.1 -U askoldo_test -d postgres; do sleep 0.2; done'], { timeout: 20_000 });
    process.env.DATABASE_URL = `postgresql://askoldo_test:${password}@127.0.0.1:${port}/postgres?sslmode=disable&connect_timeout=5`;
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}

function startLocalDatabase(directory: string) {
  const data = directory + '/data';
  execFileSync('initdb', ['-D', data, '-U', 'askoldo_test', '-A', 'trust', '--no-locale', '-E', 'UTF8'], { stdio: 'pipe' });
  execFileSync('pg_ctl', ['-D', data, '-l', directory + '/postgres.log', '-o', `-h '' -k ${directory} -p 5432`, '-w', 'start']);
  process.env.PGHOST = directory;
  process.env.PGPORT = '5432';
  process.env.PGUSERNAME = 'askoldo_test';
  process.env.DATABASE_URL = 'postgresql:///postgres?sslmode=disable&connect_timeout=5';
  return () => { execFileSync('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']); };
}

export function startTestDatabase() {
  const directory = mkdtempSync('/tmp/askoldo-api-');
  const clean = () => rmSync(directory, { recursive: true, force: true });
  try {
    const stop = process.env.ASKOLDO_TEST_DOCKER === '1' ? startDockerDatabase() : startLocalDatabase(directory);
    process.env.MEDIA_DIR = directory + '/media';
    process.env.PLAYER_CODE_KEY = randomBytes(32).toString('hex');
    return () => {
      try { stop(); } finally { clean(); }
    };
  } catch (error) {
    clean();
    throw new Error('Не удалось запустить временную PostgreSQL. Проверьте initdb и pg_ctl или Docker.', { cause: error });
  }
}

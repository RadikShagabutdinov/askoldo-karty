import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { isValidMasterCode, resetMasterCode } from '@server/modules/auth';
import { hashCode } from '@server/shared/codes';
import { connection, db, master } from '@server/shared/db';

async function readCode(resetPassword: boolean) {
  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
  }
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const input = createInterface({ input: process.stdin, output: silent, terminal: true });
  try {
    process.stderr.write((resetPassword ? 'Новый код мастера' : 'Код мастера') + ' (не менее 5 символов, ввод скрыт): ');
    const code = await input.question('');
    process.stderr.write('\nПовторите код: ');
    if (code !== await input.question('')) throw new Error('Коды различаются.');
    return code;
  } finally {
    input.close();
    process.stderr.write('\n');
  }
}

async function setup(resetPassword: boolean) {
  const configured = Boolean((await db.select({ exists: master.singleton }).from(master)).length);
  if (configured && !resetPassword) {
    console.log('Учётная запись мастера уже настроена.');
    return;
  }
  if (!configured && resetPassword) {
    throw new Error('Учётная запись мастера не настроена. Выполните npm run admin:setup.');
  }
  const code = await readCode(resetPassword);
  if (!isValidMasterCode(code)) {
    throw new Error('Введите код длиной от 5 до 256 символов в одну строку.');
  }
  if (resetPassword) {
    await resetMasterCode(code);
    console.log('Код мастера обновлён. Все сеансы мастера завершены.');
    return;
  }
  const rows = await db.insert(master).values({ codeHash: await hashCode(code) })
    .onConflictDoNothing().returning({ created: master.singleton });
  console.log(rows.length ? 'Учётная запись мастера создана.' : 'Учётная запись мастера уже настроена.');
}

try {
  await setup(process.argv[2] === '--reset-password');
} finally {
  await connection.end();
}

import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { hashCode } from './codes';
import { connection, db } from './db';
import { master } from './schema';

async function readCode() {
  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
  }
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const input = createInterface({ input: process.stdin, output: silent, terminal: true });
  try {
    process.stderr.write('Код мастера (не менее 12 символов, ввод скрыт): ');
    const code = await input.question('');
    process.stderr.write('\nПовторите код: ');
    if (code !== await input.question('')) throw new Error('Коды различаются.');
    return code;
  } finally {
    input.close();
    process.stderr.write('\n');
  }
}

async function setup() {
  if ((await db.select({ exists: master.singleton }).from(master)).length) {
    console.log('Учётная запись мастера уже настроена.');
    return;
  }
  const code = await readCode();
  if (code.trim().length < 12 || code.length > 256 || /[\r\n]/.test(code)) {
    throw new Error('Введите код длиной от 12 до 256 символов в одну строку.');
  }
  const rows = await db.insert(master).values({ codeHash: await hashCode(code) })
    .onConflictDoNothing().returning({ created: master.singleton });
  console.log(rows.length ? 'Учётная запись мастера создана.' : 'Учётная запись мастера уже настроена.');
}

try {
  await setup();
} finally {
  await connection.end();
}

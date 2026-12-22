import { and, eq, gt, lte, ne, sql } from 'drizzle-orm';
import { hashCode, verifyCode } from '@server/shared/codes';
import { db, master, sessions } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { createToken, isSessionToken, sessionSeconds, tokenHash } from './session';

export function isValidMasterCode(code: unknown): code is string {
  return typeof code === 'string' && code.trim().length >= 5 &&
    code.length <= 256 && !/[\r\n]/.test(code);
}

async function reserveMasterAttempt() {
  // Reserve the attempt in PostgreSQL before the expensive hash check.
  // Concurrent requests and server restarts share the same one-minute window.
  const newWindow = sql`${master.windowStart} <= now() - interval '1 minute'`;
  const [account] = await db.update(master).set({
    windowStart: sql`case when ${newWindow} then now() else ${master.windowStart} end`,
    attempts: sql`case when ${newWindow} then 1 else ${master.attempts} + 1 end`
  }).where(sql`${newWindow} or ${master.attempts} < 5`).returning({ hash: master.codeHash });

  if (!account) {
    if (!(await db.select({ id: master.singleton }).from(master)).length) {
      throw new ApiError(503, 'Вход ещё не настроен. Обратитесь к тому, кто настраивает сервер.');
    }
    throw new ApiError(429, 'Слишком много попыток. Попробуйте через минуту.', 60);
  }
  return account.hash;
}

export async function loginMaster(code: string) {
  const hash = await reserveMasterAttempt();
  const denied = () => { throw new ApiError(401, 'Неверный код мастера. Проверьте ввод.'); };
  if (!await verifyCode(code, hash)) return denied();

  const token = createToken();
  const saved = await db.transaction(async tx => {
    const [current] = await tx.select({ id: master.singleton }).from(master)
      .where(eq(master.codeHash, hash)).for('update');
    if (!current) return false;
    await tx.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
    await tx.insert(sessions).values({
      tokenHash: tokenHash(token),
      expiresAt: sql`now() + ${sessionSeconds} * interval '1 second'`
    });
    return true;
  });
  if (!saved) return denied();
  return token;
}

export async function changeMasterCode(token: string | undefined, currentCode: string, newCode: string) {
  const ended = () => { throw new ApiError(401, 'Сеанс завершён. Войдите ещё раз.'); };
  if (!isSessionToken(token)) return ended();

  const hash = await reserveMasterAttempt();
  if (!await verifyCode(currentCode, hash)) {
    throw new ApiError(422, 'Неверный текущий пароль. Проверьте ввод.');
  }
  const newHash = await hashCode(newCode);
  await db.transaction(async tx => {
    // Serialize password changes and the final session creation in loginMaster.
    const [account] = await tx.select({ hash: master.codeHash }).from(master).for('update');
    const [active] = await tx.select({ id: sessions.tokenHash }).from(sessions)
      .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, sql`now()`))).for('update');
    if (!active) return ended();
    if (account?.hash !== hash) {
      throw new ApiError(409, 'Пароль уже изменился. Проверьте текущий пароль.');
    }
    await tx.update(master).set({ codeHash: newHash, attempts: 0, windowStart: sql`now()` });
    await tx.delete(sessions).where(ne(sessions.tokenHash, active.id));
  });
}

export async function resetMasterCode(code: string) {
  const hash = await hashCode(code);
  await db.transaction(async tx => {
    const [account] = await tx.update(master).set({ codeHash: hash, attempts: 0, windowStart: sql`now()` })
      .returning({ id: master.singleton });
    if (!account) throw new Error('Учётная запись мастера не настроена. Выполните npm run admin:setup.');
    await tx.delete(sessions);
  });
}

export async function hasMasterSession(token: string | undefined) {
  if (!isSessionToken(token)) return false;
  const [active] = await db.select({ id: sessions.tokenHash }).from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, sql`now()`)));
  return Boolean(active);
}

export async function logoutMaster(token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
}

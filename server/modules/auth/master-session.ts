import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { verifyCode } from '../../shared/codes';
import { db, master, sessions } from '../../shared/db';
import { ApiError } from '../../shared/http';
import { createToken, isSessionToken, sessionSeconds, tokenHash } from './session';

export async function loginMaster(code: string) {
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
  if (!await verifyCode(code, account.hash)) {
    throw new ApiError(401, 'Неверный код мастера. Проверьте ввод.');
  }
  const token = createToken();
  await db.transaction(async tx => {
    await tx.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
    await tx.insert(sessions).values({
      tokenHash: tokenHash(token),
      expiresAt: sql`now() + ${sessionSeconds} * interval '1 second'`
    });
  });
  return token;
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

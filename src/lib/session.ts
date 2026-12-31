// Logging a visitor in and out.
// The browser gets a random token in a cookie; USER_SESSION keeps only the token's SHA-256,
// so reading the table is not enough to log in as somebody. Deleting the row ends the session.
import { createHash, randomBytes } from 'node:crypto';
import type { APIContext } from 'astro';
import { checkPassword, hashPassword } from './password';
import { actorBySession, createSession, deleteSession, userByLogin } from '../queries';

const COOKIE = 'session';
const DAYS = 7; // the same as SQL_SESSION_INSERT

type Context = Pick<APIContext, 'cookies' | 'url'>;
const sha256 = (token: string) => createHash('sha256').update(token).digest('hex');

/** The logged-in user, or null. */
export async function currentActor({ cookies }: Pick<Context, 'cookies'>) {
  const token = cookies.get(COOKIE)?.value;
  return token ? actorBySession(sha256(token)) : null;
}

/** Starts a new session. Any session this browser already had is ended. */
export async function logIn({ cookies, url }: Context, userId: number) {
  const old = cookies.get(COOKIE)?.value;
  const token = randomBytes(32).toString('base64url');
  await createSession(sha256(token), userId, old ? sha256(old) : null);
  cookies.set(COOKIE, token, {
    path: '/',
    httpOnly: true, // page scripts can't read it
    sameSite: 'lax',
    secure: url.protocol === 'https:', // plain http is still needed on localhost and the Wi-Fi address
    maxAge: DAYS * 24 * 60 * 60,
  });
}

export async function logOut({ cookies }: Pick<Context, 'cookies'>) {
  const token = cookies.get(COOKIE)?.value;
  cookies.delete(COOKIE, { path: '/' });
  if (token) await deleteSession(sha256(token));
}

let decoy: Promise<string> | undefined;

/** The user's id if the email or username and the password match, otherwise null. */
export async function checkLogin(login: string, password: string) {
  const user = await userByLogin(login);
  // An unknown name is checked against a throwaway hash, so it takes as long as a wrong password
  // and the response time doesn't reveal which accounts exist.
  const ok = await checkPassword(password, user?.password ?? (await (decoy ??= hashPassword('no such user'))));
  return user && ok ? user.user_id : null;
}

/** A path on this site, or "/". Refuses "//evil.example", "/\t/evil.example" and the like. */
export function localPath(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  const base = 'http://this.site';
  if (!URL.canParse(value, base)) return '/';
  const url = new URL(value, base);
  if (url.origin !== base || url.pathname.startsWith('//')) return '/';
  return url.pathname + url.search + url.hash;
}

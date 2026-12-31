






import type * as astro                           from 'astro';                              // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TActor, DB_TLogin }             from '../sql.queries';
import * as crypto                               from 'node:crypto';
import { checkPassword, hashPassword }           from './password';
import { G12_create_Session }                    from '../sql.queries';
import { G12_delete_Session }                    from '../sql.queries';
import { G12_get_ActorBySession }                from '../sql.queries';
import { G12_get_UserByLogin }                   from '../sql.queries';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SESSION:  logging in and out                         │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. Somebody logs in. checkLogin() checks the password.
 * 2. logIn() makes a random token. The browser gets it in a cookie, and USER_SESSION gets its SHA-256.
 * 3. The browser sends the cookie with every request, and currentActor() finds the user who belongs to it.
 * 4. logOut() deletes the row, so the token doesn't work anymore.
 *
 * The table only has the SHA-256 of the token. So reading the table is not enough to log in as somebody.
 */


// ══════════════════════════════════════════════
// MARK: - Types

type SESSION_TContext = Pick<astro.APIContext, 'cookies' | 'url'>;          // only what we need, so a page can give us its whole Astro
type SESSION_TCookies = Pick<astro.APIContext, 'cookies'>;




// ══════════════════════════════════════════════
// MARK: - The cookie

const COOKIE: string = 'session';
const DAYS:   number = 7;                                   // same as SQL_SESSION_INSERT

function sha256    (token:   string):           string              { return crypto.createHash('sha256').update(token).digest('hex'); }
function token_read(context: SESSION_TCookies): undefined | string  { return context.cookies.get(COOKIE)?.value;                      }




// ══════════════════════════════════════════════
// MARK: - Session

/* The user who is logged in, null ==> nobody is */
export async function currentActor(context: SESSION_TCookies): Promise<null | DB_TActor>
{
    const token: undefined | string = token_read(context);

    if (token) return G12_get_ActorBySession(sha256(token));
    else       return null;
}

/* Start a new session. If this browser already had one, that one ends. */
export async function logIn(context: SESSION_TContext, userId: number): Promise<void>
{
    const old_token: undefined | string = token_read(context);
    const new_token: string             = crypto.randomBytes(32).toString('base64url');

    await G12_create_Session(sha256(new_token), userId, old_token ? sha256(old_token) : null);

    context.cookies.set(COOKIE, new_token, {
        path:     '/',
        httpOnly: true,                                     // scripts on the page can't read it
        sameSite: 'lax',
        secure:   context.url.protocol === 'https:',        // localhost and the Wi-Fi address are plain http, it has to work there too
        maxAge:   DAYS * 24 * 60 * 60,
    });
}

export async function logOut(context: SESSION_TCookies): Promise<void>
{
    const token: undefined | string = token_read(context);

    context.cookies.delete(COOKIE, { path: '/' });
    if (token) await G12_delete_Session(sha256(token));
}




// ══════════════════════════════════════════════
// MARK: - Checking a login

let decoy: undefined | Promise<string> = undefined;

/* A hash that belongs to nobody. We make it once, when it's needed the first time. */
function decoy_hash(): Promise<string>
{
    if (decoy === undefined) {
        decoy = hashPassword('no such user');
    }
    return decoy;
}

/*
 * The id of the user, null ==> wrong name or wrong password.
 *
 * If there is no such user we still check the password, against the decoy. So both take equally long.
 * Otherwise a fast "no" would tell everybody which accounts exist. Don't return early in here!
 */
export async function checkLogin(login: string, password: string): Promise<null | number>
{
    const user:   undefined | DB_TLogin = await G12_get_UserByLogin(login);
    const stored: string                = user?.password ?? await decoy_hash();
    const ok:     boolean               = await checkPassword(password, stored);

    if (user !== undefined && ok) return user.user_id;
    else                          return null;
}




// ══════════════════════════════════════════════
// MARK: - Where to go after the login

/* A path on this site, otherwise '/'. So nobody can make a link to our login that ends on their site: "//evil.example", "/\t/evil.example" */
export function localPath(value: unknown): string
{
    const base: string = 'http://this.site';                // only to have something in front of the path, nobody ever goes there

    if (typeof value !== 'string')  return '/';
    if (!value.startsWith('/'))     return '/';
    if (!URL.canParse(value, base)) return '/';

    const url: URL = new URL(value, base);

    if (url.origin !== base)            return '/';
    if (url.pathname.startsWith('//'))  return '/';
    return url.pathname + url.search + url.hash;
}

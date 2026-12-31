






import { randomBytes, scrypt, timingSafeEqual }   from 'node:crypto';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PASSWORD:  hashing and checking                      │
 * └───────────────────────────────────────────────────────┘
 *
 * We never save a password, only its scrypt hash. You can't turn a hash back into the password.
 * It's one string, about 100 letters, so it fits into users.password:
 *
 *      scrypt$N$r$p$salt$hash
 *
 * 1. Somebody registers. hashPassword() makes the string, and we save that.
 * 2. They log in. checkPassword() hashes what they typed with the same settings and salt, and looks if the two hashes are equal.
 *
 * The settings are saved inside the string. So we can raise them later, and the old accounts still work.
 *
 * scripts/db.reset.mjs loads this file too, without Astro. So don't import anything from Astro or Vite in here.
 */


// ══════════════════════════════════════════════
// MARK: - Settings

const N:          number = 32768;                           // how much memory and time one hash takes
const R:          number = 8;                               // size of a block
const P:          number = 3;                               // how many times
const KEY_BYTES:  number = 32;
const SALT_BYTES: number = 16;                              // random, so two people with the same password get different hashes




// ══════════════════════════════════════════════
// MARK: - Functions

/* The scrypt() from Node wants a callback. This makes it something we can await. */
function derive(password: string, salt: Buffer, n: number, r: number, p: number, bytes: number): Promise<Buffer>
{
    function start(resolve: (key: Buffer) => void, reject: (error: Error) => void): void
    {
        function on_done(error: null | Error, key: Buffer): void
        {
            if (error !== null) reject(error);
            else                resolve(key);
        }
        // scrypt needs 128 * N * r bytes. What Node allows by default is just too low for our settings.
        scrypt(password.normalize('NFKC'), salt, bytes, { N: n, r: r, p: p, maxmem: 256 * n * r }, on_done);
    }
    return new Promise<Buffer>(start);
}

export async function hashPassword(password: string): Promise<string>
{
    const salt: Buffer = randomBytes(SALT_BYTES);
    const key:  Buffer = await derive(password, salt, N, R, P, KEY_BYTES);

    return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

/* false ==> wrong password, or what we saved isn't a hash at all (that account is locked) */
export async function checkPassword(password: string, stored: string): Promise<boolean>
{
    const [scheme, n, r, p, salt, hash]: string[] = stored.split('$');

    if (scheme !== 'scrypt' || !hash) return false;

    const expected: Buffer = Buffer.from(hash, 'base64');
    const actual:   Buffer = await derive(password, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p), expected.length);

    return timingSafeEqual(actual, expected);               // not actual.equals(expected), that one can stop at the first difference, and the time tells how much was right
}

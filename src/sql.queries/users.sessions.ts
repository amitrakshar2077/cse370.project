






import type { DB_TConn }                from './.db';       // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query, G12_transaction }   from './.db';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SESSIONS:  staying logged in                         │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. Somebody logs in. src/lib/session.ts makes a random token, and puts it into their cookie.
 * 2. G12_create_Session() saves the hash of that token here, for 7 days. We never save the token itself.
 * 3. On every page, G12_get_ActorBySession() in users.ts finds out who the token belongs to.
 * 4. They log out, and G12_delete_Session() deletes it.
 */




// ══════════════════════════════════════════════
// MARK: - Sessions

export const SQL_SESSION_CLEANUP: string = `DELETE FROM user_session WHERE expires_at <= CURRENT_TIMESTAMP`;
export const SQL_SESSION_DELETE:  string = `DELETE FROM user_session WHERE token_hash = ?`;
export const SQL_SESSION_INSERT:  string = `
    INSERT INTO user_session (token_hash, user_id, expires_at)
    VALUES (?, ?, CURRENT_TIMESTAMP + INTERVAL '7' DAY)
`;

export function G12_create_Session(tokenHash: string, userId: number, oldTokenHash: null | string): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
                          await db.G12_query(SQL_SESSION_CLEANUP);
        if (oldTokenHash) await db.G12_query(SQL_SESSION_DELETE, [oldTokenHash]);
                          await db.G12_query(SQL_SESSION_INSERT, [tokenHash, userId]);
    }
    return G12_transaction(work);
}

export async function G12_delete_Session(tokenHash: string): Promise<void> { await G12_query(SQL_SESSION_DELETE, [tokenHash]); }

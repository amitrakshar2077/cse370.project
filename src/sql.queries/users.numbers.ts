






import type { DB_TConn }                from './.db';       // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query, G12_transaction }   from './.db';
import { G12_queryColumn }              from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PHONE NUMBERS:  of a user                            │
 * └───────────────────────────────────────────────────────┘
 *
 * Everybody can have a few, at most PHONES_MAX. They add and remove them on /account.
 * parsePhone() in src/lib/forms.ts has already checked a number before it comes here.
 */




// ══════════════════════════════════════════════
// MARK: - Phone numbers

export const PHONES_MAX: number = 5;

type DB_TPhone = { phone: string };

export const SQL_PHONES:       string = `SELECT phone FROM user_phone WHERE user_id = ? ORDER BY phone`;
export const SQL_PHONE_INSERT: string = `INSERT INTO user_phone (user_id, phone) VALUES (?, ?)`;
export const SQL_PHONE_DELETE: string = `DELETE FROM user_phone WHERE user_id = ? AND phone = ?`;
export const SQL_USER_LOCK:    string = `SELECT user_id FROM users WHERE user_id = ? FOR UPDATE`;

export       function G12_get_UserPhones(userId: number):                Promise<string[]>  { return G12_queryColumn(SQL_PHONES,       [userId], 'phone'); }
export async function G12_remove_Phone  (userId: number, phone: string): Promise<void>      { await  G12_query      (SQL_PHONE_DELETE, [userId, phone]);   }

/* Two quick clicks run one after the other, so neither gets past the limit. */
export function G12_add_Phone(userId: number, phone: string): Promise<'ok' | 'have' | 'full'>
{
    async function work(db: DB_TConn): Promise<'ok' | 'have' | 'full'>
    {
        await db.G12_query(SQL_USER_LOCK, [userId]);
        const saved: DB_TPhone[] = await db.G12_query<DB_TPhone>(SQL_PHONES, [userId]);

        for (const row of saved) {
            if (row.phone === phone) return 'have';
        }
        if (saved.length >= PHONES_MAX) return 'full';

        await db.G12_query(SQL_PHONE_INSERT, [userId, phone]);
        return 'ok';
    }
    return G12_transaction(work);
}

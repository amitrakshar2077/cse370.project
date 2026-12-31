






import type { DB_TConn }                     from './.db';  // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TError }                    from './shared';
import type { DB_TTutorialLink }             from './ed.tutorials';
import { G12_query, G12_transaction }        from './.db';
import { G12_queryColumn, G12_queryMaybe }   from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  USERS:  who is using the website                     │
 * └───────────────────────────────────────────────────────┘
 *
 * Accounts, sessions, phone numbers, educators.
 *
 * Roles come from the specialization tables: a CUSTOMER row, a STAFF row, or both.
 * session.ts makes the tokens and cookies. Passwords arrive here already hashed.
 */




// ══════════════════════════════════════════════
// MARK: - Accounts

export type DB_TActor = {
    user_id:     number;
    first_name:  string;
    last_name:   null | string;
    email:       string;
    is_staff:    boolean;
    is_customer: boolean;
    is_educator: boolean;
    cart_count:  number;                                    // different parts in their cart, for the header: five of one part count once
};

type DB_TActorRow = Omit<DB_TActor, 'is_staff' | 'is_customer' | 'is_educator'> & {
    staff_rows:    number;                                  // 0 or 1
    customer_rows: number;
    educator_rows: number;
};

export type DB_TLogin = {
    user_id:  number;
    password: string;                                       // the hash
};

export type DB_TNewCustomer = {
    first_name:    string;
    last_name:     null | string;
    username:      string;
    email:         string;
    password_hash: string;
};

export const SQL_ACTOR: string = `
    SELECT u.user_id, u.first_name, u.last_name, u.email,
           (SELECT COUNT(*) FROM staff s    WHERE s.user_id = u.user_id) AS staff_rows,
           (SELECT COUNT(*) FROM customer c WHERE c.user_id = u.user_id) AS customer_rows,
           (SELECT COUNT(*) FROM educator e WHERE e.user_id = u.user_id) AS educator_rows,
           (SELECT COUNT(*)
              FROM cart ca JOIN cart_item ci ON ci.cart_id = ca.cart_id
             WHERE ca.customer_id = u.user_id) AS cart_count
    FROM user_session se
    JOIN users u ON u.user_id = se.user_id
    WHERE se.token_hash = ? AND se.expires_at > CURRENT_TIMESTAMP
`;

/* null ==> nobody is logged in with this token. */
export async function G12_get_ActorBySession(tokenHash: string): Promise<null | DB_TActor>
{
    const user: undefined | DB_TActorRow = await G12_queryMaybe<DB_TActorRow>(SQL_ACTOR, [tokenHash]);

    if (user === undefined) {
        return null;
    }
    return {
        user_id:     user.user_id,
        first_name:  user.first_name,
        last_name:   user.last_name,
        email:       user.email,
        is_staff:    user.staff_rows    > 0,
        is_customer: user.customer_rows > 0,
        is_educator: user.educator_rows > 0,
        cart_count:  user.cart_count,
    };
}


export const SQL_USER_BY_LOGIN: string = `
    SELECT user_id, password
    FROM users
    WHERE email = ? OR username = ?
`;

/* A username never contains "@", so one text can't match two different users. */
export function G12_get_UserByLogin(login: string): Promise<undefined | DB_TLogin> { return G12_queryMaybe<DB_TLogin>(SQL_USER_BY_LOGIN, [login, login]); }


export const SQL_USER_INSERT: string = `
    INSERT INTO users (first_name, last_name, username, email, password)
    VALUES (?, ?, ?, ?, ?)
`;
export const SQL_CUSTOMER_INSERT: string = `INSERT INTO customer (user_id) VALUES (?)`;

/* Add the user and their CUSTOMER row together. Returns the new id, or which of the two unique columns is taken. */
export async function G12_register_Customer(user: DB_TNewCustomer): Promise<number | 'username' | 'email'>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id: number = await db.G12_insert(SQL_USER_INSERT, [user.first_name, user.last_name, user.username, user.email, user.password_hash]);
        await db.G12_query(SQL_CUSTOMER_INSERT, [id]);
        return id;
    }

    try {
        return await G12_transaction(work);                 // keep the await, without it the catch below never sees the error
    }
    catch (error: unknown) {
        const db_error: DB_TError = error as DB_TError;

        if (db_error.code !== 'ER_DUP_ENTRY') {
            throw error;
        }
        if (db_error.message.includes('uq_users_username')) return 'username';      // the message names the key
        else                                                return 'email';
    }
}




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




// ══════════════════════════════════════════════
// MARK: - Educators

export type DB_TEducator = {
    bio:       null | string;
    expertise: string;
};

export const SQL_EDUCATOR:           string = `SELECT bio, expertise FROM educator WHERE user_id = ?`;
export const SQL_EDUCATOR_TUTORIALS: string = `SELECT tutorial_id, title FROM tutorial WHERE educator_id = ? ORDER BY title`;

export function G12_get_Educator         (userId: number): Promise<undefined | DB_TEducator>  { return G12_queryMaybe<DB_TEducator>(SQL_EDUCATOR,           [userId]); }
export function G12_get_EducatorTutorials(userId: number): Promise<DB_TTutorialLink[]>        { return G12_query<DB_TTutorialLink> (SQL_EDUCATOR_TUTORIALS, [userId]); }

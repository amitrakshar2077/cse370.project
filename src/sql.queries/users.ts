






import type { DB_TConn }          from './.db';             // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_transaction }        from './.db';
import { G12_is_already_there }   from './shared';
import { G12_queryMaybe }         from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  USERS:  who is using the website                     │
 * └───────────────────────────────────────────────────────┘
 *
 * Accounts: who is logged in, logging in, and registering. Passwords arrive here already hashed.
 *
 * What kind of user is it?
 *
 * Every user has a row in USERS. The kind is a row with the same user_id in another table, and one user can have more than one:
 *
 *      CUSTOMER   ==>  actor.is_customer       everybody who registers
 *      STAFF      ==>  actor.is_staff          only given in the database. The staff pages check it, there is no list of the staff on the website
 *      EDUCATOR   ==>  actor.is_educator       only given in the database
 *
 * SQL_ACTOR looks for these rows, and G12_get_ActorBySession() turns them into true or false.
 *
 *      users.sessions.ts       staying logged in
 *      users.numbers.ts        phone numbers
 *      users.educators.ts      the profile of an educator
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

/*
 * Adds the user and their CUSTOMER row together.
 *
 *      a number     it worked, this is the id of the new user
 *      'username'   somebody already has that username
 *      'email'      somebody already has that email
 *
 * We don't look first if the name is free. MariaDB checks that by itself, and gives an error if it isn't.
 * Then the error's message has the name of the key that said no, uq_users_username or the one for the email.
 *
 * Keep the await in "return await", without it the catch never sees the error.
 */
export async function G12_register_Customer(user: DB_TNewCustomer): Promise<number | 'username' | 'email'>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id: number = await db.G12_insert(SQL_USER_INSERT, [user.first_name, user.last_name, user.username, user.email, user.password_hash]);
        await db.G12_query(SQL_CUSTOMER_INSERT, [id]);
        return id;
    }

    try {
        return await G12_transaction(work);
    }
    catch (error: unknown) {
        if (G12_is_already_there(error) === false) {
            throw error;
        }

        const message: string = (error as Error).message;

        if (message.includes('uq_users_username')) return 'username';
        else                                       return 'email';
    }
}

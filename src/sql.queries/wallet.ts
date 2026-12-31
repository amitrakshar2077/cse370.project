






import type { DB_TConn }                   from './.db';    // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TBalance, DB_TPoints }    from './shared';
import { G12_query, G12_transaction }      from './.db';
import { G12_queryMaybe, G12_queryOne }    from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  WALLET:  money and reward points of a customer       │
 * └───────────────────────────────────────────────────────┘
 *
 * The balance isn't stored anywhere. It's the sum of all the entries: money in is positive, money out is negative.
 * Anything that spends money or points locks the customer first, so the same taka can't be spent twice.
 */




// ══════════════════════════════════════════════
// MARK: - Types and rates

export type DB_TTopUps = {
    bkash: string;
    nagad: string;
    card:  string;
};

export type DB_TTopUp = keyof DB_TTopUps;                   // 'bkash' | 'nagad' | 'card'

export type DB_TWalletEntry = {
    entry_id:   number;
    amount:     number;                                     // money in is positive, money out is negative
    source:     DB_TTopUp | 'points' | 'order' | 'refund';
    created_at: string;
    order_id:   null | number;
};

/* Ways to add money. Simulated, like every payment here. */
export const TOP_UPS: DB_TTopUps = {
    bkash: 'bKash',
    nagad: 'Nagad',
    card:  'Card',
};

export const TOP_UP_MIN:     number = 10;                   // the least and most taka that can be added at once
export const TOP_UP_MAX:     number = 50000;
export const TAKA_FOR_POINT: number = 1;                    // what one point becomes in the wallet, in taka




// ══════════════════════════════════════════════
// MARK: - Wallet and reward points

export const SQL_WALLET_BALANCE: string = `SELECT COALESCE(SUM(amount), 0) AS balance FROM wallet_entry WHERE customer_id = ?`;
export const SQL_WALLET_ENTRIES: string = `
    SELECT entry_id, amount, source, created_at, order_id
    FROM wallet_entry
    WHERE customer_id = ?
    ORDER BY entry_id DESC
`;
export const SQL_WALLET_ADD: string = `
    INSERT INTO wallet_entry (customer_id, amount, source)
    VALUES (?, ?, ?)
`;

export const SQL_POINTS:      string = `SELECT reward_points FROM customer WHERE user_id = ?`;
export const SQL_POINTS_LOCK: string = `SELECT reward_points FROM customer WHERE user_id = ? FOR UPDATE`;
export const SQL_POINTS_ADD:  string = `UPDATE customer SET reward_points = reward_points + ? WHERE user_id = ?`;
export const SQL_POINTS_TAKE: string = `UPDATE customer SET reward_points = reward_points - ? WHERE user_id = ?`;

export async function G12_calc_WalletBalance(customerId: number):                                    Promise<number>             { return (await G12_queryOne<DB_TBalance>(SQL_WALLET_BALANCE, [customerId])).balance;        }
export       function G12_get_WalletEntries (customerId: number):                                    Promise<DB_TWalletEntry[]>  { return G12_query<DB_TWalletEntry>      (SQL_WALLET_ENTRIES, [customerId]);                 }
export async function G12_topUp_Wallet      (customerId: number, amount: number, source: DB_TTopUp): Promise<void>               { await  G12_query                       (SQL_WALLET_ADD,     [customerId, amount, source]); }

export async function G12_get_RewardPoints(customerId: number): Promise<number>
{
    const row: undefined | DB_TPoints = await G12_queryMaybe<DB_TPoints>(SQL_POINTS, [customerId]);

    if (row === undefined) return 0;
    else                   return row.reward_points ?? 0;
}

/* Turn points into wallet money. Returns false if the customer doesn't have that many. */
export function G12_convert_Points(customerId: number, points: number): Promise<boolean>
{
    async function work(db: DB_TConn): Promise<boolean>
    {
        const customers: DB_TPoints[]           = await db.G12_query<DB_TPoints>(SQL_POINTS_LOCK, [customerId]);
        const customer:  undefined | DB_TPoints = customers[0];

        if (customer === undefined || customer.reward_points < points) {
            return false;
        }
        await db.G12_query(SQL_POINTS_TAKE, [points, customerId]);
        await db.G12_query(SQL_WALLET_ADD,  [customerId, points * TAKA_FOR_POINT, 'points']);
        return true;
    }
    return G12_transaction(work);
}

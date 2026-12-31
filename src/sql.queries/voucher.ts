






import type { DB_TMoneyOff }   from './shared';             // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_queryMaybe }      from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  VOUCHER:  codes that take a percentage off the cart  │
 * └───────────────────────────────────────────────────────┘
 *
 * G12_find_Voucher() looks a code up, G12_calc_CartDiscount() says how much it takes off.
 * Which code a customer applied isn't in the database. It's in a cookie, see src/lib/voucher.ts.
 * checkout.ts runs the same SQL again, and saves the code on the order.
 */




// ══════════════════════════════════════════════
// MARK: - Vouchers

export type DB_TVoucher = {
    code:     string;
    discount: number;                                       // percent off
    expired:  number;                                       // 0 or 1
};

/* The expiry day itself still counts. */
export const SQL_VOUCHER: string = `
    SELECT code, discount,
           CASE WHEN expiry < CURRENT_DATE THEN 1 ELSE 0 END AS expired
    FROM voucher
    WHERE code = ?
`;

export const SQL_CART_DISCOUNT: string = `
    SELECT ROUND(SUM(ci.quantity * co.price) * v.discount / 100, 2) AS money_off
    FROM voucher v
    JOIN cart ca      ON ca.customer_id = ?
    JOIN cart_item ci ON ci.cart_id = ca.cart_id
    JOIN component co ON co.component_id = ci.component_id
    WHERE v.code = ? AND v.expiry >= CURRENT_DATE
    GROUP BY v.code, v.discount
`;

/* Codes are stored in capitals, so any casing works. */
export async function G12_find_Voucher(code: string): Promise<undefined | DB_TVoucher> { return G12_queryMaybe<DB_TVoucher>(SQL_VOUCHER, [code.toUpperCase()]); }

/* What the voucher takes off the cart: 0 if the cart is empty or the code isn't valid. */
export async function G12_calc_CartDiscount(customerId: number, code: string): Promise<number>
{
    const row: undefined | DB_TMoneyOff = await G12_queryMaybe<DB_TMoneyOff>(SQL_CART_DISCOUNT, [customerId, code]);

    if (row === undefined) return 0;
    else                   return row.money_off ?? 0;
}

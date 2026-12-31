






import type { DB_TConn }                                                   from '../lib/db';        // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TBalance, DB_TMoneyOff, DB_TTotal }                       from './shared';
import type { DB_TTopUps }                                                 from './wallet';
import type { DB_TVoucher }                                                from './cart';
import { randomBytes }                                                     from 'node:crypto';
import { transaction }                                                     from '../lib/db';
import { paisa, queryMaybe }                                               from './shared';
import { SQL_CART_DISCOUNT, SQL_CART_LOCK, SQL_CART_TOTAL, SQL_VOUCHER }   from './cart';
import { SQL_WALLET_BALANCE, TOP_UPS }                                     from './wallet';
import { COURIERS }                                                        from './orders';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  CHECKOUT:  turns the cart into an order              │
 * └───────────────────────────────────────────────────────┘
 *
 * placeOrder() is the most important function of the website, and everything here is for it.
 *
 * 1. Lock             nobody else can buy or reprice these parts until we are done
 * 2. Stock            is there enough of everything?
 * 3. Voucher          is it still good?
 * 4. Price            is it still the total that the customer saw, and can they pay it?
 * 5. Save             the order, its parts, the payment and the shipment. The stock goes down, the cart is emptied
 */




// ══════════════════════════════════════════════
// MARK: - Payment methods and address

type DB_TMethods = DB_TTopUps & {
    wallet: string;
    cash:   string;
};

export type DB_TMethod = keyof DB_TMethods;                 // 'bkash' | 'nagad' | 'card' | 'wallet' | 'cash'

export type DB_TAddress = {
    street:   null | string;
    area:     null | string;
    district: null | string;
};

export const METHODS: DB_TMethods = {
    ...TOP_UPS,
    wallet: 'Wallet',
    cash:   'Cash on delivery',
};

export const SQL_ADDRESS: string = `SELECT street, area, district FROM customer WHERE user_id = ?`;

export function customerAddress(customerId: number): Promise<undefined | DB_TAddress> { return queryMaybe<DB_TAddress>(SQL_ADDRESS, [customerId]); }




// ══════════════════════════════════════════════
// MARK: - Placing the order

export type DB_TCheckout = {
    address:     { street: string; area: string; district: string };
    method:      DB_TMethod;
    courier:     string;                                    // a key of COURIERS. The charge is looked up there, never taken from the form
    voucherCode: null | string;
    expected:    number;                                    // the total the customer saw and agreed to
};

type DB_TShortPart = {
    name:      string;
    stock_qty: number;
};

type DB_TCheckoutLine = DB_TShortPart & {
    quantity: number;
};

export type DB_TCheckoutResult =
    | { ok: true;  orderId: number }
    | { ok: false; reason: 'empty' | 'voucher' | 'total' | 'wallet' }
    | { ok: false; reason: 'stock'; short: DB_TShortPart[] };


// ---------------- SQL for step 1: Lock ----------------
/*
 * Locks the parts too, so nobody else can buy or reprice them until this order is saved.
 * Always in the same order, so two checkouts can't each wait for the other.
 */
export const SQL_CHECKOUT_LINES: string = `
    SELECT co.component_id, co.name, co.price, co.stock_qty, ci.quantity
    FROM cart ca
    JOIN cart_item ci ON ci.cart_id = ca.cart_id
    JOIN component co ON co.component_id = ci.component_id
    WHERE ca.customer_id = ?
    ORDER BY co.component_id
    FOR UPDATE
`;


// ---------------- SQL for step 5: Save ----------------
export const SQL_ORDER_INSERT: string = `
    INSERT INTO orders (ship_to, customer_id, voucher_code)
    VALUES (?, ?, ?)
`;
export const SQL_ORDER_ITEMS_INSERT: string = `
    INSERT INTO order_item (order_id, component_id, quantity, unit_price)
    SELECT o.order_id, ci.component_id, ci.quantity, co.price
    FROM orders o
    JOIN cart ca      ON ca.customer_id = o.customer_id
    JOIN cart_item ci ON ci.cart_id = ca.cart_id
    JOIN component co ON co.component_id = ci.component_id
    WHERE o.order_id = ?
`;
export const SQL_TXN_PAID: string = `
    INSERT INTO transaction (method, amount, order_id, paid_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
`;
export const SQL_TXN_CASH: string = `
    INSERT INTO transaction (method, amount, order_id)
    VALUES (?, ?, ?)
`;
export const SQL_WALLET_PAY: string = `
    INSERT INTO wallet_entry (customer_id, amount, source, order_id)
    VALUES (?, ?, 'order', ?)
`;
export const SQL_SHIPMENT_INSERT: string = `
    INSERT INTO shipment (tracking_no, courier, delivery_charge, order_id)
    VALUES (?, ?, ?, ?)
`;
export const SQL_STOCK_TAKE: string = `
    UPDATE component
    SET stock_qty = stock_qty - (SELECT oi.quantity FROM order_item oi
                                 WHERE oi.order_id = ? AND oi.component_id = component.component_id)
    WHERE component_id IN (SELECT component_id FROM order_item WHERE order_id = ?)
`;
export const SQL_CART_EMPTY: string = `
    DELETE FROM cart_item
    WHERE cart_id = (SELECT cart_id FROM cart WHERE customer_id = ?)
`;
/* Only a customer who has no address yet: a one-time address doesn't replace the one they have. */
export const SQL_ADDRESS_FILL: string = `
    UPDATE customer
    SET street = ?, area = ?, district = ?
    WHERE user_id = ? AND street IS NULL AND area IS NULL AND district IS NULL
`;

function newTrackingNo(): string { return 'E77-' + randomBytes(5).toString('hex').toUpperCase(); }      // 'E77-3FA09C71B2'

/*
 * Turns the cart into a paid order: ORDER, ORDER_ITEM, TRANSACTION and SHIPMENT are saved, the stock goes down and
 * the cart is emptied, all together or not at all. Every refusal comes before the first change.
 */
export function placeOrder(customerId: number, checkout: DB_TCheckout): Promise<DB_TCheckoutResult>
{
    async function work(db: DB_TConn): Promise<DB_TCheckoutResult>
    {
        // ======== 1. Lock ========
        // Both locks come first. A second click waits here, then finds the cart empty.
                                          await db.query                  (SQL_CART_LOCK,      [customerId]);
        const lines: DB_TCheckoutLine[] = await db.query<DB_TCheckoutLine>(SQL_CHECKOUT_LINES, [customerId]);

        // ======== 2. Is everything in stock? ========
        if (lines.length === 0) {
            return { ok: false, reason: 'empty' };
        }

        const short_lines: DB_TCheckoutLine[] = [];
        for (const line of lines) {
            if (line.quantity > line.stock_qty) {
                short_lines.push(line);
            }
        }
        if (short_lines.length > 0) {
            return { ok: false, reason: 'stock', short: short_lines };
        }

        // ======== 3. Is the voucher still good? ========
        let voucher: undefined | DB_TVoucher = undefined;

        if (checkout.voucherCode) {
            const vouchers: DB_TVoucher[] = await db.query<DB_TVoucher>(SQL_VOUCHER, [checkout.voucherCode]);
            voucher = vouchers[0];

            if (voucher === undefined || voucher.expired) {
                return { ok: false, reason: 'voucher' };
            }
        }

        // ======== 4. How much is it? ========
        const totals_found: DB_TTotal[] = await db.query<DB_TTotal>(SQL_CART_TOTAL, [customerId]);
        const total:        number      = totals_found[0].total;
        let   money_off:    number      = 0;

        if (voucher !== undefined) {
            const discounts: DB_TMoneyOff[] = await db.query<DB_TMoneyOff>(SQL_CART_DISCOUNT, [customerId, voucher.code]);
            if (discounts.length > 0) {
                money_off = discounts[0].money_off ?? 0;
            }
        }

        const charge: number = COURIERS[checkout.courier].charge;
        const amount: number = (paisa(total) - paisa(money_off) + paisa(charge)) / 100;

        if (paisa(amount) !== paisa(checkout.expected)) {               // a price changed since the customer saw the total
            return { ok: false, reason: 'total' };
        }
        if (checkout.method === 'wallet') {
            // The customer is locked, so no other order can spend this money meanwhile.
            const balances: DB_TBalance[] = await db.query<DB_TBalance>(SQL_WALLET_BALANCE, [customerId]);
            if (paisa(balances[0].balance) < paisa(amount)) {
                return { ok: false, reason: 'wallet' };
            }
        }

        // ======== 5. Save it ========
        const { street, area, district }: DB_TCheckout['address'] = checkout.address;

        const ship_to:      string        = street + ', ' + area + ', ' + district;
        const voucher_code: null | string = (voucher === undefined) ? null : voucher.code;
        const order_id:     number        = await db.insert(SQL_ORDER_INSERT, [ship_to, customerId, voucher_code]);

                                          await db.query(SQL_ORDER_ITEMS_INSERT, [order_id]);
        if (checkout.method === 'cash')   await db.query(SQL_TXN_CASH,           [checkout.method, amount, order_id]);      // not paid yet
        else                              await db.query(SQL_TXN_PAID,           [checkout.method, amount, order_id]);
        if (checkout.method === 'wallet') await db.query(SQL_WALLET_PAY,         [customerId, -amount, order_id]);
                                          await db.query(SQL_SHIPMENT_INSERT,    [newTrackingNo(), checkout.courier, charge, order_id]);
                                          await db.query(SQL_STOCK_TAKE,         [order_id, order_id]);
                                          await db.query(SQL_CART_EMPTY,         [customerId]);
                                          await db.query(SQL_ADDRESS_FILL,       [street, area, district, customerId]);
        return { ok: true, orderId: order_id };
    }
    return transaction(work);
}

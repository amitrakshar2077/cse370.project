






import type { DB_TConn }                               from './.db';        // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TBalance, DB_TMoneyOff, DB_TTotal }   from './shared';
import type { DB_TTopUps }                             from './wallet';
import type { DB_TVoucher }                            from './voucher';
import * as crypto                                     from 'node:crypto';
import { G12_transaction }                             from './.db';
import { G12_paisa, G12_queryMaybe }                   from './shared';
import { SQL_CART_LOCK, SQL_CART_TOTAL }               from './cart';
import { SQL_CART_DISCOUNT, SQL_VOUCHER }              from './voucher';
import { SQL_WALLET_BALANCE, TOP_UPS }                 from './wallet';
import { COURIERS }                                    from './orders.shipment';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  CHECKOUT:  turns the cart into an order              │
 * └───────────────────────────────────────────────────────┘
 *
 * G12_place_Order() is the most important function of the website, and everything here is for it.
 * It's at the bottom of this file. Read it first: it only calls the functions of these five steps, one after the other.
 *
 * 1. Lock             nobody else can buy or reprice these parts until we are done
 * 2. Stock            is there enough of everything?
 * 3. Voucher          is it still good?
 * 4. Price            is it still the total that the customer saw, and can they pay it?
 * 5. Save             the order, its parts, the payment and the shipment. The stock goes down, the cart is emptied
 *
 * Steps 1 to 4 change nothing. If something is wrong there, we stop, and the cart is still the same.
 *
 * Many functions here get a db. It comes from G12_transaction(), so they all run in the same transaction.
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

export function G12_get_CustomerAddress(customerId: number): Promise<undefined | DB_TAddress> { return G12_queryMaybe<DB_TAddress>(SQL_ADDRESS, [customerId]); }




// ══════════════════════════════════════════════
// MARK: - Types

/*
 * DB_TShipTo               where it goes. Unlike DB_TAddress, all three are filled in
 * DB_TCheckout             what the customer picked on the checkout page
 * DB_TShortPart            a part that we don't have enough of
 * DB_TCheckoutLine         one part in the cart, and how many of it
 * DB_TCheckoutResult       it worked, or the reason why not
 */

type DB_TShipTo = {
    street:   string;
    area:     string;
    district: string;
};

export type DB_TCheckout = {
    address:     DB_TShipTo;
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




// ══════════════════════════════════════════════
// MARK: - Step 1: Lock

/*
 * SQL_CHECKOUT_LINES       the parts in the cart. FOR UPDATE locks them, so nobody else can buy or reprice them until this order is saved
 *                          Always sorted by their id, so two checkouts can't each wait for the other
 *
 * G12_lock_CartLines()     locks the customer, then the parts. If somebody clicks twice, the second click waits here, and then finds the cart empty
 *                          Both locks have to come before every other SELECT of the transaction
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

async function G12_lock_CartLines(db: DB_TConn, customerId: number): Promise<DB_TCheckoutLine[]>
{
           await db.G12_query                  (SQL_CART_LOCK,      [customerId]);
    return await db.G12_query<DB_TCheckoutLine>(SQL_CHECKOUT_LINES, [customerId]);
}




// ══════════════════════════════════════════════
// MARK: - Step 2: Stock

/*
 * G12_find_ShortLines()    the parts that we don't have enough of. An empty list is good
 */

function G12_find_ShortLines(lines: DB_TCheckoutLine[]): DB_TCheckoutLine[]
{
    const short_lines: DB_TCheckoutLine[] = [];

    for (const line of lines) {
        if (line.quantity > line.stock_qty) {
            short_lines.push(line);
        }
    }
    return short_lines;
}




// ══════════════════════════════════════════════
// MARK: - Step 3: Voucher

/*
 * G12_find_GoodVoucher()   undefined ==> there is no such code, or it has expired since the customer typed it into the cart
 */

async function G12_find_GoodVoucher(db: DB_TConn, code: string): Promise<undefined | DB_TVoucher>
{
    const vouchers: DB_TVoucher[]           = await db.G12_query<DB_TVoucher>(SQL_VOUCHER, [code]);
    const voucher:  undefined | DB_TVoucher = vouchers[0];

    if (voucher === undefined) {
        return undefined;
    }
    if (voucher.expired) {
        return undefined;
    }
    return voucher;
}




// ══════════════════════════════════════════════
// MARK: - Step 4: Price

/*
 * G12_calc_MoneyOff()      what the voucher takes off. No voucher ==> 0
 * G12_calc_OrderPrice()    parts - voucher + delivery. It counts in paisa, because those are whole numbers. See G12_paisa() in shared.ts
 * G12_is_same_money()      12.50 and 12.5 are the same, also after a computer has added them up
 * G12_is_wallet_enough()   the customer is locked, so no other order can spend this money meanwhile
 */

async function G12_calc_MoneyOff(db: DB_TConn, customerId: number, voucher: undefined | DB_TVoucher): Promise<number>
{
    if (voucher === undefined) {
        return 0;
    }

    const discounts: DB_TMoneyOff[] = await db.G12_query<DB_TMoneyOff>(SQL_CART_DISCOUNT, [customerId, voucher.code]);

    if (discounts.length === 0) {
        return 0;
    }
    return discounts[0].money_off ?? 0;
}

async function G12_calc_OrderPrice(db: DB_TConn, customerId: number, voucher: undefined | DB_TVoucher, delivery: number): Promise<number>
{
    const totals:    DB_TTotal[] = await db.G12_query<DB_TTotal>(SQL_CART_TOTAL, [customerId]);
    const parts:     number      = totals[0].total;
    const money_off: number      = await G12_calc_MoneyOff(db, customerId, voucher);

    return (G12_paisa(parts) - G12_paisa(money_off) + G12_paisa(delivery)) / 100;
}

function G12_is_same_money(a: number, b: number): boolean { return G12_paisa(a) === G12_paisa(b); }

async function G12_is_wallet_enough(db: DB_TConn, customerId: number, price: number): Promise<boolean>
{
    const balances: DB_TBalance[] = await db.G12_query<DB_TBalance>(SQL_WALLET_BALANCE, [customerId]);
    return G12_paisa(balances[0].balance) >= G12_paisa(price);
}




// ══════════════════════════════════════════════
// MARK: - Step 5: Save

/*
 * SQL_ORDER_ITEMS_INSERT   copies the parts from the cart into the order, with the price of today
 * SQL_TXN_CASH             has no paid_at, because cash is only paid at the door
 * SQL_ADDRESS_FILL         only for a customer who has no address yet. A one-time address doesn't replace the one they have
 *
 * G12_make_TrackingNo()    'E77-3FA09C71B2'
 *
 * G12_save_Order()         ORDERS and ORDER_ITEM. Returns the number of the new order, everything after it needs that
 * G12_save_Payment()       TRANSACTION. Paying with the wallet also takes the money out of it
 * G12_save_Shipment()      SHIPMENT
 * G12_empty_Cart()         the parts leave the shelf and the cart. The stock goes first, then the cart
 */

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
export const SQL_ADDRESS_FILL: string = `
    UPDATE customer
    SET street = ?, area = ?, district = ?
    WHERE user_id = ? AND street IS NULL AND area IS NULL AND district IS NULL
`;

function G12_make_TrackingNo(): string { return 'E77-' + crypto.randomBytes(5).toString('hex').toUpperCase(); }

async function G12_save_Order(db: DB_TConn, customerId: number, address: DB_TShipTo, voucher: undefined | DB_TVoucher): Promise<number>
{
    const ship_to:      string        = address.street + ', ' + address.area + ', ' + address.district;
    const voucher_code: null | string = (voucher === undefined) ? null : voucher.code;
    const order_id:     number        = await db.G12_insert(SQL_ORDER_INSERT, [ship_to, customerId, voucher_code]);

    await db.G12_query(SQL_ORDER_ITEMS_INSERT, [order_id]);
    return order_id;
}

async function G12_save_Payment(db: DB_TConn, customerId: number, orderId: number, method: DB_TMethod, price: number): Promise<void>
{
    if (method === 'cash') {
        await db.G12_query(SQL_TXN_CASH, [method, price, orderId]);
    }
    else {
        await db.G12_query(SQL_TXN_PAID, [method, price, orderId]);
    }

    if (method === 'wallet') {
        await db.G12_query(SQL_WALLET_PAY, [customerId, -price, orderId]);          // minus ==> money goes out
    }
}

async function G12_save_Shipment(db: DB_TConn, orderId: number, courier: string, delivery: number): Promise<void>
{
    await db.G12_query(SQL_SHIPMENT_INSERT, [G12_make_TrackingNo(), courier, delivery, orderId]);
}

async function G12_empty_Cart(db: DB_TConn, customerId: number, orderId: number): Promise<void>
{
    await db.G12_query(SQL_STOCK_TAKE, [orderId, orderId]);
    await db.G12_query(SQL_CART_EMPTY, [customerId]);
}




// ══════════════════════════════════════════════
// MARK: - Actual Checkout

/*
 * G12_place_Order()        all of it is saved, or nothing. That's what G12_transaction() is for
 *
 * return { ok: false, ... } leaves work() early. Nothing was changed until then, so there is nothing to undo.
 * If step 5 throws an error in the middle, G12_transaction() undoes what was already saved.
 */

export function G12_place_Order(customerId: number, checkout: DB_TCheckout): Promise<DB_TCheckoutResult>
{
    async function work(db: DB_TConn): Promise<DB_TCheckoutResult>
    {
        // 1. Lock
        const lines: DB_TCheckoutLine[] = await G12_lock_CartLines(db, customerId);

        if (lines.length === 0) {
            return { ok: false, reason: 'empty' };
        }

        // 2. Stock
        const short_lines: DB_TCheckoutLine[] = G12_find_ShortLines(lines);

        if (short_lines.length > 0) {
            return { ok: false, reason: 'stock', short: short_lines };
        }

        // 3. Voucher
        let voucher: undefined | DB_TVoucher = undefined;

        if (checkout.voucherCode) {
            voucher = await G12_find_GoodVoucher(db, checkout.voucherCode);

            if (voucher === undefined) {
                return { ok: false, reason: 'voucher' };
            }
        }

        // 4. Price
        const delivery: number = COURIERS[checkout.courier].charge;
        const price:    number = await G12_calc_OrderPrice(db, customerId, voucher, delivery);

        if (G12_is_same_money(price, checkout.expected) === false) {
            return { ok: false, reason: 'total' };
        }
        if (checkout.method === 'wallet' && await G12_is_wallet_enough(db, customerId, price) === false) {
            return { ok: false, reason: 'wallet' };
        }

        // 5. Save
        const address:  DB_TShipTo = checkout.address;
        const order_id: number     = await G12_save_Order(db, customerId, address, voucher);

        await G12_save_Payment (db, customerId, order_id, checkout.method, price);
        await G12_save_Shipment(db, order_id, checkout.courier, delivery);
        await G12_empty_Cart   (db, customerId, order_id);
        await db.G12_query     (SQL_ADDRESS_FILL, [address.street, address.area, address.district, customerId]);

        return { ok: true, orderId: order_id };
    }
    return G12_transaction(work);
}

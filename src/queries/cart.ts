






import type { DB_TConn }                  from '../lib/db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TMoneyOff, DB_TTotal }   from './shared';
import { query, transaction }             from '../lib/db';
import { queryMaybe, queryOne }           from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  CART:  before the customer pays                      │
 * └───────────────────────────────────────────────────────┘
 *
 * The cart, "Add all to cart", vouchers.
 * A cart doesn't reserve anything. checkout.ts checks the stock and the voucher again.
 */




// ══════════════════════════════════════════════
// MARK: - Cart

export type DB_TCartItem = {
    component_id: number;
    name:         string;
    price:        number;
    stock_qty:    number;
    quantity:     number;
    subtotal:     number;
};

export type DB_TCartAdded = {
    added:     boolean;                                     // false ==> not enough in stock, nothing changed
    inCart:    number;                                      // how many of this part are in the cart now
    stock_qty: number;
};

type DB_TStock    = { stock_qty: number };
type DB_TCartId   = { cart_id:   number };
type DB_TQuantity = { quantity:  number };

export const SQL_CART_ITEMS: string = `
    SELECT co.component_id, co.name, co.price, co.stock_qty, ci.quantity,
           ci.quantity * co.price AS subtotal
    FROM cart ca
    JOIN cart_item ci ON ci.cart_id = ca.cart_id
    JOIN component co ON co.component_id = ci.component_id
    WHERE ca.customer_id = ?
    ORDER BY co.name
`;

export const SQL_CART_TOTAL: string = `
    SELECT COALESCE(SUM(ci.quantity * co.price), 0) AS total
    FROM cart ca
    JOIN cart_item ci ON ci.cart_id = ca.cart_id
    JOIN component co ON co.component_id = ci.component_id
    WHERE ca.customer_id = ?
`;

/* The lock keeps the customer's row until the transaction ends, so two quick clicks run one after the other. */
export const SQL_CART_LOCK:     string = `SELECT user_id FROM customer WHERE user_id = ? FOR UPDATE`;
export const SQL_CART_FIND:     string = `SELECT cart_id FROM cart WHERE customer_id = ?`;
export const SQL_CART_INSERT:   string = `INSERT INTO cart (customer_id) VALUES (?)`;
export const SQL_CART_QUANTITY: string = `SELECT quantity FROM cart_item WHERE cart_id = ? AND component_id = ?`;
export const SQL_CART_STOCK:    string = `SELECT stock_qty FROM component WHERE component_id = ?`;

export const SQL_CART_ADD: string = `
    INSERT INTO cart_item (cart_id, component_id, quantity)
    VALUES (?, ?, ?)
`;
export const SQL_CART_UPDATE: string = `
    UPDATE cart_item
    SET quantity = ?
    WHERE component_id = ? AND cart_id = (SELECT cart_id FROM cart WHERE customer_id = ?)
`;
export const SQL_CART_REMOVE: string = `
    DELETE FROM cart_item
    WHERE component_id = ? AND cart_id = (SELECT cart_id FROM cart WHERE customer_id = ?)
`;

export       function cartItems     (customerId: number):                      Promise<DB_TCartItem[]>  { return query<DB_TCartItem>        (SQL_CART_ITEMS,  [customerId]);              }
export async function cartTotal     (customerId: number):                      Promise<number>          { return (await queryOne<DB_TTotal> (SQL_CART_TOTAL,  [customerId])).total;       }
export async function removeFromCart(customerId: number, componentId: number): Promise<void>            { await  query                      (SQL_CART_REMOVE, [componentId, customerId]); }

/* Add pieces of a part, on top of any already in the cart. If that is more than the stock, nothing changes. */
export function addToCart(customerId: number, componentId: number, quantity: number): Promise<DB_TCartAdded>
{
    async function work(db: DB_TConn): Promise<DB_TCartAdded>
    {
        await db.query(SQL_CART_LOCK, [customerId]);

        const parts:     DB_TStock[]            = await db.query<DB_TStock> (SQL_CART_STOCK, [componentId]);
        const stock_qty: number                 = parts[0].stock_qty;
        const carts:     DB_TCartId[]           = await db.query<DB_TCartId>(SQL_CART_FIND,  [customerId]);
        const cart:      undefined | DB_TCartId = carts[0];         // undefined ==> they never added anything before

        let item: undefined | DB_TQuantity = undefined;             // undefined ==> this part isn't in the cart yet

        if (cart !== undefined) {
            const items: DB_TQuantity[] = await db.query<DB_TQuantity>(SQL_CART_QUANTITY, [cart.cart_id, componentId]);
            item = items[0];
        }

        const old_quantity: number = (item === undefined) ? 0 : item.quantity;
        const new_quantity: number = old_quantity + quantity;

        if (new_quantity > stock_qty) {
            return { added: false, inCart: old_quantity, stock_qty: stock_qty };
        }

        if (item !== undefined) {
            await db.query(SQL_CART_UPDATE, [new_quantity, componentId, customerId]);
        }
        else {
            const cart_id: number = (cart === undefined) ? await db.insert(SQL_CART_INSERT, [customerId]) : cart.cart_id;
            await db.query(SQL_CART_ADD, [cart_id, componentId, quantity]);
        }
        return { added: true, inCart: new_quantity, stock_qty: stock_qty };
    }
    return transaction(work);
}

/* Set the quantity and return null, or change nothing and return the stock if there isn't enough. */
export function setCartQuantity(customerId: number, componentId: number, quantity: number): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<null | number>
    {
        await db.query(SQL_CART_LOCK, [customerId]);

        const parts: DB_TStock[]           = await db.query<DB_TStock>(SQL_CART_STOCK, [componentId]);
        const part:  undefined | DB_TStock = parts[0];

        if (part === undefined)        return 0;
        if (quantity > part.stock_qty) return part.stock_qty;

        await db.query(SQL_CART_UPDATE, [quantity, componentId, customerId]);
        return null;
    }
    return transaction(work);
}




// ══════════════════════════════════════════════
// MARK: - "Add all to cart"

/*
 * Everything a tutorial or a project needs, on top of what is already in the cart. A part without enough stock is left out.
 * A project can be built more than once, so its quantities are multiplied.
 */

type DB_TList = 'tutorial' | 'project';

type DB_TListSource = {
    from:     string;                                       // the table with the parts
    id:       string;                                       // its column for the tutorial or project
    quantity: string;
};

type DB_TShortId = { component_id: number };

const LISTS: Record<DB_TList, DB_TListSource> = {
    tutorial: { from: 'tutorial_components', id: 'tutorial_id', quantity: 'li.quantity'     },
    project:  { from: 'requires',            id:'project_id',  quantity: 'li.quantity * ?' },
};

/* The parts that don't have enough stock. */
export function sqlCartAllShort(list: DB_TList): string
{
    const source: DB_TListSource = LISTS[list];

    return `
    SELECT li.component_id
    FROM ${source.from} li
    JOIN component co      ON co.component_id = li.component_id
    LEFT JOIN cart ca      ON ca.customer_id = ?
    LEFT JOIN cart_item ci ON ci.cart_id = ca.cart_id AND ci.component_id = li.component_id
    WHERE li.${source.id} = ? AND COALESCE(ci.quantity, 0) + ${source.quantity} > co.stock_qty
    `;
}

/* All the others go into the cart. */
export function sqlCartAddAll(list: DB_TList): string
{
    const source: DB_TListSource = LISTS[list];

    return `
    INSERT INTO cart_item (cart_id, component_id, quantity)
    SELECT ca.cart_id, li.component_id, ${source.quantity}
    FROM ${source.from} li
    JOIN component co      ON co.component_id = li.component_id
    JOIN cart ca           ON ca.customer_id = ?
    LEFT JOIN cart_item ci ON ci.cart_id = ca.cart_id AND ci.component_id = li.component_id
    WHERE li.${source.id} = ? AND COALESCE(ci.quantity, 0) + ${source.quantity} <= co.stock_qty
    ON DUPLICATE KEY UPDATE quantity = cart_item.quantity + VALUES(quantity)
    `;
}

/* Returns the ids of the parts that were left out. `times` is the value for the ? in source.quantity, a tutorial has none. */
function addListToCart(list: DB_TList, customerId: number, id: number, times: number[]): Promise<number[]>
{
    async function work(db: DB_TConn): Promise<number[]>
    {
        await db.query(SQL_CART_LOCK, [customerId]);

        const carts: DB_TCartId[] = await db.query<DB_TCartId>(SQL_CART_FIND, [customerId]);
        if (carts.length === 0) {
            await db.insert(SQL_CART_INSERT, [customerId]);
        }

        const short_parts: DB_TShortId[] = await db.query<DB_TShortId>(sqlCartAllShort(list), [          customerId, id, ...times]);
                                           await db.query             (sqlCartAddAll(list),   [...times, customerId, id, ...times]);
        const short_ids:   number[]      = [];

        for (const part of short_parts) {
            short_ids.push(part.component_id);
        }
        return short_ids;
    }
    return transaction(work);
}

export function addTutorialToCart(customerId: number, tutorialId: number):                Promise<number[]>  { return addListToCart('tutorial', customerId, tutorialId, []);       }
export function addProjectToCart (customerId: number, projectId: number, builds: number): Promise<number[]>  { return addListToCart('project',  customerId, projectId,  [builds]); }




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
export async function findVoucher(code: string): Promise<undefined | DB_TVoucher> { return queryMaybe<DB_TVoucher>(SQL_VOUCHER, [code.toUpperCase()]); }

/* What the voucher takes off the cart: 0 if the cart is empty or the code isn't valid. */
export async function cartDiscount(customerId: number, code: string): Promise<number>
{
    const row: undefined | DB_TMoneyOff = await queryMaybe<DB_TMoneyOff>(SQL_CART_DISCOUNT, [customerId, code]);

    if (row === undefined) return 0;
    else                   return row.money_off ?? 0;
}

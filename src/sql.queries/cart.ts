






import type { DB_TConn }                from './.db';       // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TTotal }               from './shared';
import { G12_query, G12_transaction }   from './.db';
import { G12_queryOne }                 from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  CART:  before the customer pays                      │
 * └───────────────────────────────────────────────────────┘
 *
 * The Cart where you can add items that you wanna buy
 * "Add all to cart" button is in ed.tutorials.addToCart.ts
 * vouchers are in voucher.ts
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

export type DB_TCartId   = { cart_id:   number };
       type DB_TStock    = { stock_qty: number };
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

export       function  G12_get_CartItems (customerId: number):                      Promise<DB_TCartItem[]>  { return G12_query<DB_TCartItem>        (SQL_CART_ITEMS,  [customerId]);              }
export async function G12_calc_CartTotal (customerId: number):                      Promise<number>          { return (await G12_queryOne<DB_TTotal> (SQL_CART_TOTAL,  [customerId])).total;       }
export async function G12_removeFrom_Cart(customerId: number, componentId: number): Promise<void>            { await  G12_query                      (SQL_CART_REMOVE, [componentId, customerId]); }

/* Add pieces of a part, on top of any already in the cart. If that is more than the stock, nothing changes. */
export function G12_addTo_Cart(customerId: number, componentId: number, quantity: number): Promise<DB_TCartAdded>
{
    async function work(db: DB_TConn): Promise<DB_TCartAdded>
    {
        await db.G12_query(SQL_CART_LOCK, [customerId]);

        const parts:     DB_TStock[]            = await db.G12_query<DB_TStock> (SQL_CART_STOCK, [componentId]);
        const stock_qty: number                 = parts[0].stock_qty;
        const carts:     DB_TCartId[]           = await db.G12_query<DB_TCartId>(SQL_CART_FIND,  [customerId]);
        const cart:      undefined | DB_TCartId = carts[0];         // undefined ==> they never added anything before

        let item: undefined | DB_TQuantity = undefined;             // undefined ==> this part isn't in the cart yet

        if (cart !== undefined) {
            const items: DB_TQuantity[] = await db.G12_query<DB_TQuantity>(SQL_CART_QUANTITY, [cart.cart_id, componentId]);
            item = items[0];
        }

        const old_quantity: number = (item === undefined) ? 0 : item.quantity;
        const new_quantity: number = old_quantity + quantity;

        if (new_quantity > stock_qty) {
            return { added: false, inCart: old_quantity, stock_qty: stock_qty };
        }

        if (item !== undefined) {
            await db.G12_query(SQL_CART_UPDATE, [new_quantity, componentId, customerId]);
        }
        else {
            const cart_id: number = (cart === undefined) ? await db.G12_insert(SQL_CART_INSERT, [customerId]) : cart.cart_id;
            await db.G12_query(SQL_CART_ADD, [cart_id, componentId, quantity]);
        }
        return { added: true, inCart: new_quantity, stock_qty: stock_qty };
    }
    return G12_transaction(work);
}

/* Set the quantity and return null, or change nothing and return the stock if there isn't enough. */
export function G12_set_CartQuantity(customerId: number, componentId: number, quantity: number): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<null | number>
    {
        await db.G12_query(SQL_CART_LOCK, [customerId]);

        const parts: DB_TStock[]           = await db.G12_query<DB_TStock>(SQL_CART_STOCK, [componentId]);
        const part:  undefined | DB_TStock = parts[0];

        if (part === undefined)        return 0;
        if (quantity > part.stock_qty) return part.stock_qty;

        await db.G12_query(SQL_CART_UPDATE, [quantity, componentId, customerId]);
        return null;
    }
    return G12_transaction(work);
}

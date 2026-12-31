






import type { DB_TConn }                          from './.db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TOrderStatus }                   from './orders';
import type { DB_TOrderLock, DB_TOrderPayment }   from './shared';
import { G12_transaction }                        from './.db';
import { POINTS_SQL }                             from './orders';
import { SQL_CART_LOCK }                          from './cart';
import { SQL_POINTS_ADD }                         from './wallet';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  STATUS UPDATE:  shipped, delivered or cancelled      │
 * └───────────────────────────────────────────────────────┘
 *
 *      pending  ==>  shipped  ==>  delivered       staff move it, one step at a time: G12_advance_Order()
 *      pending  ==>  cancelled                     the customer does it:              G12_cancel_Order()
 *
 * Both lock the order first, so two people can't change it at the same time.
 * Refunds of delivered orders are in tickets.ts. They use some of the SQL from here.
 */




// ══════════════════════════════════════════════
// MARK: - For both

export const SQL_ORDER_LOCK:   string = `SELECT status, customer_id FROM orders WHERE order_id = ? FOR UPDATE`;
export const SQL_ORDER_STATUS: string = `UPDATE orders SET status = ? WHERE order_id = ?`;




// ══════════════════════════════════════════════
// MARK: - Next step: shipped, delivered

type DB_TEarned = { points: number };

/* Only cash is still unpaid on delivery. Other payments keep their date. */
export const SQL_TXN_COLLECT: string = `
    UPDATE transaction
    SET paid_at = CURRENT_TIMESTAMP
    WHERE order_id = ? AND paid_at IS NULL
`;

export const SQL_ORDER_POINTS: string = `
    SELECT ${POINTS_SQL} AS points
    FROM transaction tx
    JOIN shipment s ON s.order_id = tx.order_id
    WHERE tx.order_id = ?
`;

/*
 * pending ==> shipped, or shipped ==> delivered. Delivered also marks cash as paid and gives the reward points.
 * Returns false if the order wasn't at the step before.
 */
export function G12_advance_Order(orderId: number, to: 'shipped' | 'delivered'): Promise<boolean>
{
    const step_before: DB_TOrderStatus = (to === 'shipped') ? 'pending' : 'shipped';

    async function work(db: DB_TConn): Promise<boolean>
    {
        const orders: DB_TOrderLock[]           = await db.G12_query<DB_TOrderLock>(SQL_ORDER_LOCK, [orderId]);
        const order:  undefined | DB_TOrderLock = orders[0];

        if (order === undefined || order.status !== step_before) {
            return false;
        }
        await db.G12_query(SQL_ORDER_STATUS, [to, orderId]);

        if (to === 'delivered') {
            await db.G12_query(SQL_CART_LOCK,   [order.customer_id]);
            await db.G12_query(SQL_TXN_COLLECT, [orderId]);

            const earned: DB_TEarned[] = await db.G12_query<DB_TEarned>(SQL_ORDER_POINTS, [orderId]);
            if (earned.length > 0) {
                await db.G12_query(SQL_POINTS_ADD, [earned[0].points, order.customer_id]);
            }
        }
        return true;
    }
    return G12_transaction(work);
}




// ══════════════════════════════════════════════
// MARK: - Cancelling

/* Locked in the same order as at checkout, so the two can't each wait for the other. */
export const SQL_ORDER_PARTS_LOCK: string = `
    SELECT co.component_id
    FROM order_item oi
    JOIN component co ON co.component_id = oi.component_id
    WHERE oi.order_id = ?
    ORDER BY co.component_id
    FOR UPDATE
`;
export const SQL_STOCK_RETURN: string = `
    UPDATE component
    SET stock_qty = stock_qty + (SELECT oi.quantity FROM order_item oi
                                 WHERE oi.order_id = ? AND oi.component_id = component.component_id)
    WHERE component_id IN (SELECT component_id FROM order_item WHERE order_id = ?)
`;
export const SQL_ORDER_PAYMENT: string = `
    SELECT tx.amount, tx.paid_at, tx.amount - s.delivery_charge AS parts_paid, ${POINTS_SQL} AS points
    FROM transaction tx
    JOIN shipment s ON s.order_id = tx.order_id
    WHERE tx.order_id = ?
`;
export const SQL_WALLET_REFUND: string = `
    INSERT INTO wallet_entry (customer_id, amount, source, order_id)
    VALUES (?, ?, 'refund', ?)
`;

/*
 * The customer cancels an order that hasn't been sent: the parts go back on the shelf and whatever was paid,
 * delivery included, goes to the wallet. Returns false if it isn't their order or it is no longer pending.
 */
export function G12_cancel_Order(customerId: number, orderId: number): Promise<boolean>
{
    async function work(db: DB_TConn): Promise<boolean>
    {
        const orders: DB_TOrderLock[]           = await db.G12_query<DB_TOrderLock>(SQL_ORDER_LOCK, [orderId]);
        const order:  undefined | DB_TOrderLock = orders[0];

        if (order === undefined || order.customer_id !== customerId || order.status !== 'pending') {
            return false;
        }
        await db.G12_query(SQL_CART_LOCK,        [customerId]);
        await db.G12_query(SQL_ORDER_PARTS_LOCK, [orderId]);
        await db.G12_query(SQL_ORDER_STATUS,     ['cancelled', orderId]);
        await db.G12_query(SQL_STOCK_RETURN,     [orderId, orderId]);

        const payments: DB_TOrderPayment[]           = await db.G12_query<DB_TOrderPayment>(SQL_ORDER_PAYMENT, [orderId]);
        const payment:  undefined | DB_TOrderPayment = payments[0];

        if (payment !== undefined && payment.paid_at && payment.amount > 0) {       // cash isn't paid yet, so there's nothing to give back
            await db.G12_query(SQL_WALLET_REFUND, [customerId, payment.amount, orderId]);
        }
        return true;
    }
    return G12_transaction(work);
}

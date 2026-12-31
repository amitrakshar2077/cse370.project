






import type { DB_TConn }                          from './.db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TMethod }                        from './checkout';
import type { DB_TOrderLock, DB_TOrderPayment }   from './shared';
import type { DB_TTicketStatus }                  from './tickets';
import { G12_query, G12_transaction }             from './.db';
import { G12_queryMaybe }                         from './shared';
import { SQL_CART_LOCK }                          from './cart';
import { SQL_POINTS_ADD }                         from './wallet';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  ORDERS:  after the customer has ordered              │
 * └───────────────────────────────────────────────────────┘
 *
 *      pending  ==>  shipped  ==>  delivered       staff move it, one step at a time: G12_advance_Order()
 *      pending  ==>  cancelled                     the customer does it:              G12_cancel_Order()
 *
 * An order is made in checkout.ts. Refunds are in tickets.ts.
 */




// ══════════════════════════════════════════════
// MARK: - Orders

export type DB_TOrderStatus = 'pending' | 'shipped' | 'delivered' | 'cancelled';

export type DB_TOrderLine = {
    order_id:     number;
    component_id: number;
    name:         string;
    quantity:     number;
    unit_price:   number;
    subtotal:     number;
};

export type DB_TOrder = {
    order_id:        number;
    order_date:      string;
    status:          DB_TOrderStatus;
    ship_to:         string;
    voucher_code:    null | string;
    items_total:     number;                                // the parts added up, before the voucher
    money_off:       number;
    order_total:     number;                                // what the customer pays: items_total - money_off + delivery_charge

    // The payment. All null if the order was cancelled before one was made.
    method:          null | DB_TMethod;
    amount:          null | number;
    paid_at:         null | string;

    // The shipment. null if the order was cancelled before one was made.
    tracking_no:     null | string;
    courier:         null | string;
    delivery_charge: number;

    points:          null | number;                         // reward points the order earns when it is delivered
    refunded:        null | number;                         // what went back to the wallet, after cancelling or an approved refund
    refund_status:   null | DB_TTicketStatus;               // the refund request, if there is one
    lines:           DB_TOrderLine[];
};

export type DB_TStaffOrder = DB_TOrder & {
    first_name: string;
    last_name:  null | string;
    phones:     null | string;                              // the customer's numbers, with commas between
};

type DB_TOrderBare      = Omit<DB_TOrder,      'lines'>;    // the same without its lines, they come from a second query
type DB_TStaffOrderBare = Omit<DB_TStaffOrder, 'lines'>;

/* One reward point for each this many taka paid for parts (after the voucher, without delivery). */
export const TAKA_PER_POINT: number = 100;

const POINTS_SQL: string = `FLOOR((tx.amount - s.delivery_charge) / ${TAKA_PER_POINT})`;

/*
 * Orders with their totals, payment and shipment. `where` picks the orders.
 * No expiry check on the voucher: an order keeps its discount after it runs out.
 */
function G12_ordersSql(where: string, sort: string, for_staff: boolean): string
{
    const staff_columns: string = `,
           u.first_name, u.last_name,
           (SELECT GROUP_CONCAT(up.phone ORDER BY up.phone) FROM user_phone up WHERE up.user_id = t.customer_id) AS phones`;
    const staff_join: string = 'JOIN users u ON u.user_id = t.customer_id';

    return `
    SELECT t.order_id, t.order_date, t.status, t.ship_to, t.voucher_code,
           t.items_total, t.money_off, 
                                         COALESCE(s.delivery_charge, 0) AS delivery_charge,
           t.items_total - t.money_off + COALESCE(s.delivery_charge, 0) AS order_total,
           tx.method, tx.amount, tx.paid_at, s.tracking_no, s.courier,
           ${POINTS_SQL} AS points, w.amount AS refunded, k.status AS refund_status${for_staff ? staff_columns : ''}
    FROM (
      SELECT o.order_id, o.order_date, o.status, o.ship_to, o.customer_id, o.voucher_code,
             SUM(oi.quantity * oi.unit_price) AS items_total,
             ROUND(SUM(oi.quantity * oi.unit_price) * COALESCE(v.discount, 0) / 100, 2) AS money_off
      FROM orders o
      JOIN order_item oi  ON oi.order_id = o.order_id
      LEFT JOIN voucher v ON v.code = o.voucher_code
      WHERE ${where}
      GROUP BY o.order_id, o.order_date, o.status, o.ship_to, o.customer_id, o.voucher_code, v.discount
    ) t
    LEFT JOIN transaction tx ON tx.order_id = t.order_id
    LEFT JOIN shipment s     ON s.order_id = t.order_id
    LEFT JOIN wallet_entry w ON w.order_id = t.order_id AND w.source = 'refund'
    LEFT JOIN ticket k       ON k.order_id = t.order_id
    ${for_staff ? staff_join : ''}
    ORDER BY ${sort}
    `;
}

function G12_orderLinesSql(where: string): string
{
    return `
    SELECT oi.order_id, oi.component_id, co.name, oi.quantity, oi.unit_price,
           oi.quantity * oi.unit_price AS subtotal
    FROM orders o
    JOIN order_item oi ON oi.order_id = o.order_id
    JOIN component co  ON co.component_id = oi.component_id
    WHERE ${where}
    ORDER BY co.name
    `;
}

/* Give every order its own lines. T is the order of a customer or of the staff page, like a C++ template. */
function G12_withLines<T extends { order_id: number }>(orders: T[], lines: DB_TOrderLine[]): (T & { lines: DB_TOrderLine[] })[]
{
    const orders_with_lines: (T & { lines: DB_TOrderLine[] })[] = [];

    for (const order of orders) {
        const own_lines: DB_TOrderLine[] = [];

        for (const line of lines) {
            if (line.order_id === order.order_id) {
                own_lines.push(line);
            }
        }
        orders_with_lines.push({ ...order, lines: own_lines });
    }
    return orders_with_lines;
}


// ---------------- For the customer ----------------
export const SQL_ORDERS:      string =     G12_ordersSql('o.customer_id = ?', 't.order_date DESC, t.order_id DESC', false);
export const SQL_ORDER_LINES: string = G12_orderLinesSql('o.customer_id = ?');

/* A customer's orders, newest first, each with its lines. */
export async function G12_get_CustomerOrders(customerId: number): Promise<DB_TOrder[]>
{
    const [orders, lines]: [DB_TOrderBare[], DB_TOrderLine[]] = await Promise.all([
        G12_query<DB_TOrderBare>(SQL_ORDERS,      [customerId]),
        G12_query<DB_TOrderLine>(SQL_ORDER_LINES, [customerId]),
    ]);
    return G12_withLines(orders, lines);
}


// ---------------- For the staff ----------------
const OPEN:     string = "o.status IN ('pending', 'shipped')";
const FINISHED: string = "o.status IN ('delivered', 'cancelled')";

/* Orders still to send or deliver, oldest first, or the finished ones, newest first. */
export function G12_sqlStaffOrders(finished: boolean): string
{
    if (finished) return G12_ordersSql(FINISHED, 't.order_date DESC, t.order_id DESC', true);
    else          return G12_ordersSql(OPEN,     't.order_date, t.order_id',           true);
}

export function G12_sqlStaffOrderLines(finished: boolean): string
{
    if (finished) return G12_orderLinesSql(FINISHED);
    else          return G12_orderLinesSql(OPEN);
}

export async function G12_get_StaffOrders(finished: boolean): Promise<DB_TStaffOrder[]>
{
    const [orders, lines]: [DB_TStaffOrderBare[], DB_TOrderLine[]] = await Promise.all([
        G12_query<DB_TStaffOrderBare>(G12_sqlStaffOrders(finished)),
        G12_query<DB_TOrderLine>     (G12_sqlStaffOrderLines(finished)),
    ]);
    return G12_withLines(orders, lines);
}




// ══════════════════════════════════════════════
// MARK: - Shipments

export type DB_TCourier = {
    name:   string;
    charge: number;                                         // in taka
};

export type DB_TTracked = {
    tracking_no: string;
    courier:     string;
    order_date:  string;
    status:      DB_TOrderStatus;
};

/* What the customer can pick at checkout. */
export const COURIERS: Record<string, DB_TCourier> = {
    steadfast: { name: 'Steadfast', charge: 60 },
    redx:      { name: 'RedX',      charge: 70 },
    pathao:    { name: 'Pathao',    charge: 80 },
};

export function G12_courierName(key: string): string
{
    if (Object.hasOwn(COURIERS, key)) return COURIERS[key].name;
    else                              return key;
}

/* Anyone with the number can look, so no name, address or parts. */
export const SQL_TRACK: string = `
    SELECT s.tracking_no, s.courier, o.order_date, o.status
    FROM shipment s
    JOIN orders o ON o.order_id = s.order_id
    WHERE s.tracking_no = ?
`;

export function G12_track_Order(trackingNo: string): Promise<undefined | DB_TTracked> { return G12_queryMaybe<DB_TTracked>(SQL_TRACK, [trackingNo]); }




// ══════════════════════════════════════════════
// MARK: - Next step: shipped, delivered

type DB_TEarned = { points: number };

export const SQL_ORDER_LOCK:   string = `SELECT status, customer_id FROM orders WHERE order_id = ? FOR UPDATE`;
export const SQL_ORDER_STATUS: string = `UPDATE orders SET status = ? WHERE order_id = ?`;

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

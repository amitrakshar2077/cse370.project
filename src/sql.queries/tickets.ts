






import type { DB_TConn }                                              from './.db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { T_FileType, T_Upload }                                  from '../lib/uploads';
import type { DB_TOrderLock, DB_TOrderPayment, DB_TPoints }           from './shared';
import type { DB_TActor }                                             from './users';
import { G12_query, G12_transaction }                                 from './.db';
import { FILES_TICKET }                                               from '../lib/uploads';
import { G12_paisa, G12_queryMaybe }                                  from './shared';
import { SQL_POINTS_LOCK, SQL_POINTS_TAKE, TAKA_FOR_POINT }           from './wallet';
import { SQL_ORDER_LOCK, SQL_ORDER_PARTS_LOCK, SQL_ORDER_PAYMENT }    from './orders.statusUpdate';
import { SQL_STOCK_RETURN, SQL_WALLET_REFUND }                        from './orders.statusUpdate';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  TICKETS:  refunds and support messages               │
 * └───────────────────────────────────────────────────────┘
 *
 * A ticket is a conversation between a customer and the staff, and both can send files with it.
 *
 *      refund:  G12_ask_Refund()  ==>  open  ==>  G12_decide_Refund()  ==>  approved or rejected
 *      help:    G12_ask_Help()    ==>  open  <==>  answered              G12_reply_Ticket() moves it, back and forth
 *
 * The first message is in ticket, everything after it is in ticket_message. The files are in ticket_file.
 * Whose turn is it? We don't save that. If the customer wrote last, they are waiting for the staff.
 */




// ══════════════════════════════════════════════
// MARK: - Lists

export type DB_TTicketKind   = 'refund' | 'help';
export type DB_TTicketStatus = 'open' | 'approved' | 'rejected' | 'answered';

export type DB_TTicket = {
    ticket_id:       number;
    kind:            DB_TTicketKind;
    message:         string;                                // the first one
    status:          DB_TTicketStatus;
    created_at:      string;
    order_id:        null | number;
    refunded:        null | number;                         // what an approved refund put in the wallet
    replies:         number;                                // messages after the first one
    last_at:         string;                                // when somebody wrote the last time
    waits_for_staff: number;                                // 1 ==> the customer wrote last,  0 ==> the staff did
};

export type DB_TStaffTicket = DB_TTicket & {
    customer_id: number;
    first_name:  string;
    last_name:   null | string;
    email:       string;
    parts_paid:  null | number;                             // what the customer paid for the parts, without delivery
};

const LAST_WRITER: string = `(SELECT m.user_id FROM ticket_message m WHERE m.ticket_id = k.ticket_id ORDER BY m.message_id DESC LIMIT 1)`;
const WAITS:       string = `COALESCE(${LAST_WRITER}, k.customer_id) = k.customer_id`;

const TICKET_COLUMNS: string = `k.ticket_id, k.kind, k.message, k.status, k.created_at, k.order_id, w.amount AS refunded,
           (SELECT COUNT(*) FROM ticket_message m WHERE m.ticket_id = k.ticket_id) AS replies,
           COALESCE((SELECT MAX(m.sent_at) FROM ticket_message m WHERE m.ticket_id = k.ticket_id), k.created_at) AS last_at,
           ${WAITS} AS waits_for_staff`;

const STAFF_TICKET_SELECT: string = `
    SELECT ${TICKET_COLUMNS},
           k.customer_id, u.first_name, u.last_name, u.email, tx.amount - s.delivery_charge AS parts_paid
    FROM ticket k
    JOIN users u             ON u.user_id = k.customer_id
    LEFT JOIN transaction tx ON tx.order_id = k.order_id
    LEFT JOIN shipment s     ON s.order_id = k.order_id
    LEFT JOIN wallet_entry w ON w.order_id = k.order_id AND w.source = 'refund'
`;

export const SQL_TICKETS: string = `
    SELECT ${TICKET_COLUMNS}
    FROM ticket k
    LEFT JOIN wallet_entry w ON w.order_id = k.order_id AND w.source = 'refund'
    WHERE k.customer_id = ?
    ORDER BY last_at DESC, k.ticket_id DESC
`;

/* What the staff still have to do, longest waiting first. Or the rest, newest first.
 * An open refund stays in the first list until somebody decides, even if we asked the customer something. */
export function G12_sqlStaffTickets(closed: boolean): string
{
    return `${STAFF_TICKET_SELECT}
    WHERE ${closed ? 'NOT ' : ''}(k.status = 'open' OR ${WAITS})
    ORDER BY ${closed ? 'last_at DESC, k.ticket_id DESC' : 'waits_for_staff DESC, last_at, k.ticket_id'}
    `;
}

export function G12_get_CustomerTickets(customerId: number): Promise<DB_TTicket[]>       { return G12_query<DB_TTicket>     (SQL_TICKETS, [customerId]); }
export function    G12_get_StaffTickets(closed: boolean):    Promise<DB_TStaffTicket[]>  { return G12_query<DB_TStaffTicket>(G12_sqlStaffTickets(closed));   }




// ══════════════════════════════════════════════
// MARK: - One ticket

export type DB_TTicketMessage = {
    message_id: number;
    user_id:    number;
    first_name: string;
    body:       string;                                     // '' ==> only files
    sent_at:    string;
};

export type DB_TTicketFile = {
    file_id:    number;
    message_id: null | number;                              // null ==> it came with the first message
    name:       string;
    type:       T_FileType;
    size:       number;                                     // bytes
};

export type DB_TTicketContent = {
    name:    string;
    type:    T_FileType;
    content: Buffer;
};

/* The last line is the lock on the door: only your own ticket, or any ticket if you are staff. */
export const SQL_TICKET_FIND: string = `${STAFF_TICKET_SELECT}
    WHERE k.ticket_id = ?
      AND (k.customer_id = ? OR ? = 1)
`;
export const SQL_TICKET_MESSAGES: string = `
    SELECT m.message_id, m.user_id, u.first_name, m.body, m.sent_at
    FROM ticket_message m
    JOIN users u ON u.user_id = m.user_id
    WHERE m.ticket_id = ?
    ORDER BY m.message_id
`;
export const SQL_TICKET_FILES: string = `
    SELECT file_id, message_id, name, type, size
    FROM ticket_file
    WHERE ticket_id = ?
    ORDER BY file_id
`;
const SQL_TICKET_CONTENT: string = `
    SELECT f.name, f.type, f.content
    FROM ticket_file f
    JOIN ticket k ON k.ticket_id = f.ticket_id
    WHERE f.file_id = ?
      AND (k.customer_id = ? OR ? = 1)
`;

export function G12_find_Ticket   (ticketId: number, actor: DB_TActor): Promise<undefined | DB_TStaffTicket>    { return G12_queryMaybe<DB_TStaffTicket>  (SQL_TICKET_FIND,    [ticketId, actor.user_id, Number(actor.is_staff)]); }
export function G12_get_TicketFile(fileId:   number, actor: DB_TActor): Promise<undefined | DB_TTicketContent>  { return G12_queryMaybe<DB_TTicketContent>(SQL_TICKET_CONTENT, [fileId,   actor.user_id, Number(actor.is_staff)]); }

export function G12_get_TicketMessages(ticketId: number): Promise<DB_TTicketMessage[]>  { return G12_query<DB_TTicketMessage>(SQL_TICKET_MESSAGES, [ticketId]); }
export function G12_get_TicketFiles   (ticketId: number): Promise<DB_TTicketFile[]>     { return G12_query<DB_TTicketFile>   (SQL_TICKET_FILES,    [ticketId]); }




// ══════════════════════════════════════════════
// MARK: - Asking

export const SQL_TICKET_OF_ORDER: string = `SELECT ticket_id FROM ticket WHERE order_id = ?`;
export const SQL_TICKET_HELP: string = `
    INSERT INTO ticket (kind, message, customer_id)
    VALUES ('help', ?, ?)
`;
export const SQL_TICKET_REFUND: string = `
    INSERT INTO ticket (kind, message, customer_id, order_id)
    VALUES ('refund', ?, ?, ?)
`;
export const SQL_TICKET_FILE_ADD: string = `
    INSERT INTO ticket_file (ticket_id, message_id, name, type, size, content)
    VALUES (?, ?, ?, ?, ?, ?)
`;

/* message_id = null ==> they belong to the first message */
async function G12_filesSave(db: DB_TConn, ticketId: number, message_id: null | number, files: T_Upload[]): Promise<void>
{
    for (const file of files) {
        await db.G12_query(SQL_TICKET_FILE_ADD, [ticketId, message_id, file.name, file.type, file.content.length, file.content]);
    }
}

/* Returns the number of the new ticket. */
export function G12_ask_Help(customerId: number, message: string, files: T_Upload[]): Promise<number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const ticket_id: number = await db.G12_insert(SQL_TICKET_HELP, [message, customerId]);

        await G12_filesSave(db, ticket_id, null, files);
        return ticket_id;
    }
    return G12_transaction(work);
}

/* Ask for a refund, once per delivered order. Returns the number of the new ticket.
 * null ==> it isn't their order, it wasn't delivered, or they asked before. */
export function G12_ask_Refund(customerId: number, orderId: number, message: string, files: T_Upload[]): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<null | number>
    {
        const orders: DB_TOrderLock[]           = await db.G12_query<DB_TOrderLock>(SQL_ORDER_LOCK, [orderId]);
        const order:  undefined | DB_TOrderLock = orders[0];

        if (order === undefined || order.customer_id !== customerId || order.status !== 'delivered') {
            return null;
        }

        const asked_before: unknown[] = await db.G12_query(SQL_TICKET_OF_ORDER, [orderId]);
        if (asked_before.length > 0) {
            return null;
        }

        const ticket_id: number = await db.G12_insert(SQL_TICKET_REFUND, [message, customerId, orderId]);
        await G12_filesSave(db, ticket_id, null, files);
        return ticket_id;
    }
    return G12_transaction(work);
}




// ══════════════════════════════════════════════
// MARK: - Writing back

/*
 * G12_lock_Ticket()        reads the ticket, and locks it. If two people answer at once, the second one waits here. undefined ==> no such ticket
 * G12_files_fit()          can these files still be added, or would the ticket get more than FILES_TICKET?
 * G12_messageSave()        one message, and the files that came with it
 *
 * G12_reply_Ticket()       the customer or the staff write another message
 *      'ok'                it's sent
 *      'none'              there is no such ticket, or it isn't theirs
 *      'full'              the ticket would get too many files
 *
 *                          A help ticket opens again when the customer writes, and is answered when the staff writes.
 *                          A refund doesn't change here, only in G12_decide_Refund()
 */

type DB_TTicketLock = {
    kind:        DB_TTicketKind;
    status:      DB_TTicketStatus;
    customer_id: number;
    order_id:    number;
};

export const SQL_TICKET_LOCK:       string = `SELECT kind, status, customer_id, order_id FROM ticket WHERE ticket_id = ? FOR UPDATE`;
export const SQL_TICKET_FILE_COUNT: string = `SELECT COUNT(*) AS files FROM ticket_file WHERE ticket_id = ? FOR UPDATE`;
export const SQL_TICKET_MESSAGE_ADD: string = `
    INSERT INTO ticket_message (ticket_id, user_id, body)
    VALUES (?, ?, ?)
`;
export const SQL_TICKET_CLOSE: string = `
    UPDATE ticket
    SET status = ?, staff_id = ?, closed_at = CURRENT_TIMESTAMP
    WHERE ticket_id = ?
`;
export const SQL_TICKET_REOPEN: string = `
    UPDATE ticket
    SET status = 'open', staff_id = NULL, closed_at = NULL
    WHERE ticket_id = ?
`;

async function G12_lock_Ticket(db: DB_TConn, ticketId: number): Promise<undefined | DB_TTicketLock>
{
    const tickets: DB_TTicketLock[] = await db.G12_query<DB_TTicketLock>(SQL_TICKET_LOCK, [ticketId]);
    return tickets[0];
}

async function G12_files_fit(db: DB_TConn, ticketId: number, files: T_Upload[]): Promise<boolean>
{
    if (files.length === 0) {
        return true;
    }

    const counts: { files: number }[] = await db.G12_query<{ files: number }>(SQL_TICKET_FILE_COUNT, [ticketId]);
    return counts[0].files + files.length <= FILES_TICKET;
}

async function G12_messageSave(db: DB_TConn, ticketId: number, userId: number, body: string, files: T_Upload[]): Promise<void>
{
    const message_id: number = await db.G12_insert(SQL_TICKET_MESSAGE_ADD, [ticketId, userId, body]);
    await G12_filesSave(db, ticketId, message_id, files);
}

export function G12_reply_Ticket(ticketId: number, actor: DB_TActor, body: string, files: T_Upload[]): Promise<'ok' | 'none' | 'full'>
{
    async function work(db: DB_TConn): Promise<'ok' | 'none' | 'full'>
    {
        // 1. Lock
        const ticket: undefined | DB_TTicketLock = await G12_lock_Ticket(db, ticketId);

        // 2. Check
        if (ticket === undefined) {
            return 'none';
        }

        const is_mine: boolean = (ticket.customer_id === actor.user_id);

        if (is_mine === false && actor.is_staff === false) {
            return 'none';
        }
        if (await G12_files_fit(db, ticketId, files) === false) {
            return 'full';
        }

        // 3. Save
        await G12_messageSave(db, ticketId, actor.user_id, body, files);

        if (ticket.kind === 'help') {
            if (is_mine) await db.G12_query(SQL_TICKET_REOPEN, [ticketId]);
            else         await db.G12_query(SQL_TICKET_CLOSE,  ['answered', actor.user_id, ticketId]);
        }
        return 'ok';
    }
    return G12_transaction(work);
}




// ══════════════════════════════════════════════
// MARK: - Deciding a refund

/*
 * DB_TDecision             what the staff picked on the ticket's page
 * DB_TRefund               what the customer gets back, and what they give back
 *
 * G12_calc_Refund()        only the maths, it changes nothing. For example, an order of ৳500 earned 5 points:
 *                              they still have all 5       ==>  we take 5 points, and pay ৳500
 *                              they have 2 of them left    ==>  we take 2 points, and pay ৳497, because they turned the other 3 into ৳3 before
 *                          Delivery isn't paid back, so it starts from parts_paid
 * G12_pay_Refund()         the money goes into the wallet, the points are taken back. restock ==> the parts go back on the shelf
 * G12_make_ReplyText()     there is always a message. Without one, the customer would have written last, and the ticket would keep waiting for the staff
 *
 * G12_decide_Refund()      staff approve or reject a refund
 *      'ok'                it's done
 *      'own'               it's the staff member's own ticket, somebody else has to decide
 *      'closed'            there is nothing to decide
 *      'full'              the ticket would get more than FILES_TICKET files
 */

export type DB_TDecision = {
    status:  'approved' | 'rejected';
    reply:   string;                                        // '' ==> we write one sentence ourselves
    files:   T_Upload[];
    restock: boolean;                                       // approved refunds only: the parts came back fit to sell
};

type DB_TRefund = {
    points: number;                                         // taken back from the customer
    money:  number;                                         // paid into their wallet
};

function G12_calc_Refund(payment: DB_TOrderPayment, points_left: number): DB_TRefund
{
    const points_taken:   number = Math.min(payment.points, points_left);           // we can't take more than they have
    const points_missing: number = payment.points - points_taken;
    const money_missing:  number = points_missing * TAKA_FOR_POINT;

    return {
        points: points_taken,
        money:  (G12_paisa(payment.parts_paid) - G12_paisa(money_missing)) / 100,
    };
}

async function G12_pay_Refund(db: DB_TConn, ticket: DB_TTicketLock, restock: boolean): Promise<void>
{
    // 1. Lock
    const customers: DB_TPoints[] = await db.G12_query<DB_TPoints>(SQL_POINTS_LOCK,      [ticket.customer_id]);
    if (restock)                    await db.G12_query            (SQL_ORDER_PARTS_LOCK, [ticket.order_id]);

    // 2. How much?
    const payments: DB_TOrderPayment[] = await db.G12_query<DB_TOrderPayment>(SQL_ORDER_PAYMENT, [ticket.order_id]);
    const refund:   DB_TRefund         = G12_calc_Refund(payments[0], customers[0].reward_points);

    // 3. Save
    if (refund.points > 0) await db.G12_query(SQL_POINTS_TAKE,   [refund.points, ticket.customer_id]);
    if (refund.money  > 0) await db.G12_query(SQL_WALLET_REFUND, [ticket.customer_id, refund.money, ticket.order_id]);
    if (restock)           await db.G12_query(SQL_STOCK_RETURN,  [ticket.order_id, ticket.order_id]);
}

function G12_make_ReplyText(decision: DB_TDecision): string
{
    if (decision.reply !== '')          return decision.reply;
    if (decision.status === 'approved') return 'Your refund is approved.';
    else                                return 'Your refund is rejected.';
}

export function G12_decide_Refund(ticketId: number, actor: DB_TActor, decision: DB_TDecision): Promise<'ok' | 'own' | 'closed' | 'full'>
{
    async function work(db: DB_TConn): Promise<'ok' | 'own' | 'closed' | 'full'>
    {
        // 1. Lock
        const ticket: undefined | DB_TTicketLock = await G12_lock_Ticket(db, ticketId);

        // 2. Check
        if (ticket === undefined)                 return 'closed';
        if (ticket.kind !== 'refund')             return 'closed';
        if (ticket.status !== 'open')             return 'closed';
        if (ticket.customer_id === actor.user_id) return 'own';
        if (actor.is_staff === false)             return 'own';

        if (await G12_files_fit(db, ticketId, decision.files) === false) {
            return 'full';
        }

        // 3. Pay
        if (decision.status === 'approved') {
            await G12_pay_Refund(db, ticket, decision.restock);
        }

        // 4. Answer, and close the ticket
        await G12_messageSave(db, ticketId, actor.user_id, G12_make_ReplyText(decision), decision.files);
        await db.G12_query(SQL_TICKET_CLOSE, [decision.status, actor.user_id, ticketId]);
        return 'ok';
    }
    return G12_transaction(work);
}

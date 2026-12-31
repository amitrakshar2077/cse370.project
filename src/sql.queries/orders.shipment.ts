






import type { DB_TOrderStatus }   from './orders';          // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_queryMaybe }         from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SHIPMENT:  who brings the order, and where it is     │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. The customer picks one of the COURIERS at checkout. checkout.ts makes the shipment, with a random tracking number.
 * 2. Anybody with that number can look at /track: G12_track_Order()
 *
 * The shipment has no status of its own, /track shows the one of the order. orders.statusUpdate.ts changes it.
 */




// ══════════════════════════════════════════════
// MARK: - Couriers

export type DB_TCourier = {
    name:   string;
    charge: number;                                         // in taka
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




// ══════════════════════════════════════════════
// MARK: - Tracking

export type DB_TTracked = {
    tracking_no: string;
    courier:     string;
    order_date:  string;
    status:      DB_TOrderStatus;
};

/* Anyone with the number can look, so no name, address or parts. */
export const SQL_TRACK: string = `
    SELECT s.tracking_no, s.courier, o.order_date, o.status
    FROM shipment s
    JOIN orders o ON o.order_id = s.order_id
    WHERE s.tracking_no = ?
`;

export function G12_track_Order(trackingNo: string): Promise<undefined | DB_TTracked> { return G12_queryMaybe<DB_TTracked>(SQL_TRACK, [trackingNo]); }

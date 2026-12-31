






import type { DB_TOrderStatus }   from './orders';          // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query }              from './.db';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SHARED:  what more than one file here needs          │
 * └───────────────────────────────────────────────────────┘
 *
 * Pages can't get these, index.ts doesn't pass them on.
 */




// ══════════════════════════════════════════════
// MARK: - Types

export type DB_TTotal    = { total:         number };
export type DB_TBalance  = { balance:       number };
export type DB_TPoints   = { reward_points: number };
export type DB_TMoneyOff = { money_off:     null | number };

export type DB_TOrderLock = {
    status:      DB_TOrderStatus;
    customer_id: number;
};

export type DB_TOrderPayment = {
    amount:     number;
    paid_at:    null | string;
    parts_paid: number;                                     // without delivery
    points:     number;
};

type DB_TError = { code?: string };                         // what kind of error, like 'ER_DUP_ENTRY'




// ══════════════════════════════════════════════
// MARK: - Helpers

/* G12_query() always gives a list. These two give only its first row. */
export async function G12_queryOne  <T>(sql: string, params: unknown[]): Promise<T>              { return (await G12_query<T>(sql, params))[0]; }     // there's always one, like when counting
export async function G12_queryMaybe<T>(sql: string, params: unknown[]): Promise<undefined | T>  { return (await G12_query<T>(sql, params))[0]; }     // undefined ==> no such row

/* One column of every row, as a plain list. */
export async function G12_queryColumn(sql: string, params: unknown[], column: string): Promise<string[]>
{
    const rows:   Record<string, string>[] = await G12_query<Record<string, string>>(sql, params);
    const values: string[]                 = [];

    for (const row of rows) {
        values.push(row[column]);
    }
    return values;
}

/* MariaDB says ER_DUP_ENTRY when a row like this is already there, for example a user with the same email. Any other error is a real problem. */
export function G12_is_already_there(error: unknown): boolean { return (error as DB_TError).code === 'ER_DUP_ENTRY'; }

/* ৳12.50 ==> 1250. Whole numbers, because 0.1 + 0.2 isn't exactly 0.3 on a computer. */
export function G12_paisa(taka: number): number { return Math.round(taka * 100); }




// ══════════════════════════════════════════════
// MARK: - SQL

/* The start of every query that lists parts. The kind comes from whichever subtype table has a row (disjoint, total). */
export const PART_SELECT: string = `
    SELECT co.component_id, co.name, co.price, co.stock_qty, co.package,
           co.category_id, cat.name AS category_name,
           (SELECT MIN(ci.image) FROM component_image ci WHERE ci.component_id = co.component_id) AS image,
           CASE
             WHEN r.component_id  IS NOT NULL THEN 'Resistor'
             WHEN ca.component_id IS NOT NULL THEN 'Capacitor'
             WHEN i.component_id  IS NOT NULL THEN 'IC'
             WHEN m.component_id  IS NOT NULL THEN 'Microcontroller'
             WHEN s.component_id  IS NOT NULL THEN 'Sensor'
             WHEN mo.component_id IS NOT NULL THEN 'Module'
           END AS kind,
           r.resistance, r.tolerance, ca.capacitance, ca.voltage,
           i.pin_count, i.ic_family, m.architecture, m.clock_mhz,
           s.sensor_type, s.op_voltage, mo.interface, mo.input_voltage
    FROM component co
    JOIN category cat             ON cat.category_id = co.category_id
    LEFT JOIN resistor r          ON r.component_id  = co.component_id
    LEFT JOIN capacitor ca        ON ca.component_id = co.component_id
    LEFT JOIN ic i                ON i.component_id  = co.component_id
    LEFT JOIN microcontroller m   ON m.component_id  = co.component_id
    LEFT JOIN sensor s            ON s.component_id  = co.component_id
    LEFT JOIN module mo           ON mo.component_id = co.component_id
`;

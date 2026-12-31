






import { G12_query }                          from './.db';
import { PART_SELECT }                        from './shared';
import { G12_queryColumn, G12_queryMaybe }    from './shared';
import { G12_queryOne }                       from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PARTS:  what the shop sells                          │
 * └───────────────────────────────────────────────────────┘
 *
 * One part with everything on its page, and the lists on the home page.
 * In the database a part is called COMPONENT.
 *
 *      parts.categories.ts         the drawers, and the breadcrumb
 *      parts.reviews.ts            the reviews
 *      parts.inventory.ts          for the staff: the stock. Its .update, .restock and .supplier files change things
 *      search.ts                   the lists of parts, with their filters
 */




// ══════════════════════════════════════════════
// MARK: - A row in a list of parts

export type DB_TKind = 'Resistor' | 'Capacitor' | 'IC' | 'Microcontroller' | 'Sensor' | 'Module';

export type DB_TPartRow = {
    component_id:  number;
    name:          string;
    price:         number;
    stock_qty:     number;
    package:       null | string;
    category_id:   number;
    category_name: string;
    image:         null | string;                           // its first photo, 'arduino-uno-r3.jpg'. lib/part-images.ts makes an address from it
    kind:          DB_TKind;

    // Every kind has two columns of its own. For all the other kinds they are null.
    resistance:    null | number;       tolerance:     null | number;       // Resistor
    capacitance:   null | number;       voltage:       null | number;       // Capacitor
    pin_count:     null | number;       ic_family:     null | string;       // IC
    architecture:  null | string;       clock_mhz:     null | number;       // Microcontroller
    sensor_type:   null | string;       op_voltage:    null | string;       // Sensor
    interface:     null | string;       input_voltage: null | string;       // Module
};

// The lists of the search page and the categories, with their filters, are in search.ts




// ══════════════════════════════════════════════
// MARK: - Components

export type DB_TPartDetail = DB_TPartRow & {
    description:    null | string;
    datasheet:      null | string;
    alternative_of: null | number;
    brand:          null | string;                          // 'Texas Instruments',  null ==> we don't know
    manufacturer:   null | string;
};

export type DB_TPin = {
    pin_no:   number;
    label:    string;
    function: string;
};

export type DB_TPriceChange = {
    component_id: number;
    name:         string;
    changed_at:   string;
    old_price:    number;
    new_price:    number;
};

export type DB_TLowestPrice = {
    price:    number;
    ended_at: null | string;                                // null ==> it still costs that today
};

type DB_TPartPrice = Omit<DB_TPriceChange, 'name'>;         // everything except the name

/* replace() moves the inner query 2 spaces to the right. The brand and the manufacturer are both companies, so COMPANY is joined twice. */
export const SQL_PART: string = `
    SELECT d.*, co.description, co.datasheet, co.alternative_of,
           br.name AS brand, mk.name AS manufacturer
    FROM (
      ${PART_SELECT.replace(/^/gm, '  ')}
    ) AS d
    JOIN component co    ON co.component_id = d.component_id
    LEFT JOIN company br ON br.company_id   = co.brand_id
    LEFT JOIN company mk ON mk.company_id   = co.manufacturer_id
    WHERE d.component_id = ?
`;

export const SQL_IMAGES: string = `SELECT image FROM component_image WHERE component_id = ? ORDER BY image`;

export const SQL_PINS: string = `
    SELECT pin_no, label, function
    FROM pin
    WHERE component_id = ?
    ORDER BY pin_no
`;

export const SQL_PRICE_HISTORY: string = `
    SELECT component_id, changed_at, old_price, new_price
    FROM price_history
    WHERE component_id = ?
    ORDER BY changed_at DESC
`;

/* Every price it ever had is today's price, or the old_price of a change. The change also says when that price ended. */
export const SQL_LOWEST_PRICE: string = `
    SELECT price, ended_at
    FROM (
      SELECT price, NULL AS ended_at
      FROM component
      WHERE component_id = ?
      UNION ALL
      SELECT old_price, changed_at
      FROM price_history
      WHERE component_id = ?
    ) AS every_price
    ORDER BY price, ended_at IS NOT NULL, ended_at DESC
    LIMIT 1
`;

/* Parts listed as an alternative to this one, plus the part this one is an alternative to. */
export const SQL_ALTERNATIVES: string = `
    ${PART_SELECT}
    WHERE co.alternative_of = ?
       OR co.component_id = (SELECT alternative_of FROM component WHERE component_id = ?)
    ORDER BY co.price
`;

export function G12_get_Part            (id: number): Promise<undefined | DB_TPartDetail>  { return G12_queryMaybe<DB_TPartDetail>(SQL_PART,          [id]);          }
export function G12_get_PartImages      (id: number): Promise<string[]>                    { return G12_queryColumn               (SQL_IMAGES,        [id], 'image'); }
export function G12_get_PartPins        (id: number): Promise<DB_TPin[]>                   { return G12_query<DB_TPin>            (SQL_PINS,          [id]);          }
export function G12_get_PartPriceHistory(id: number): Promise<DB_TPartPrice[]>             { return G12_query<DB_TPartPrice>      (SQL_PRICE_HISTORY, [id]);          }
export function G12_get_PartLowestPrice (id: number): Promise<DB_TLowestPrice>             { return G12_queryOne<DB_TLowestPrice>(SQL_LOWEST_PRICE,  [id, id]);      }
export function G12_get_PartAlternatives(id: number): Promise<DB_TPartRow[]>               { return G12_query<DB_TPartRow>        (SQL_ALTERNATIVES,  [id, id]);      }




// ══════════════════════════════════════════════
// MARK: - Home page lists

export type DB_TTotals = {
    parts:      number;
    categories: number;
};

export type DB_TBestSeller = {
    component_id: number;
    name:         string;
    sold:         number;
};

export const SQL_RECENT_PRICE_CHANGES: string = `
    SELECT ph.component_id, co.name, ph.changed_at, ph.old_price, ph.new_price
    FROM price_history ph
    JOIN component co ON co.component_id = ph.component_id
    ORDER BY ph.changed_at DESC
    LIMIT 5
`;

export const SQL_TOTALS: string = `
    SELECT
      (SELECT COUNT(*) FROM component) AS parts,
      (SELECT COUNT(*) FROM category)  AS categories
`;

export const SQL_LOW_STOCK: string = `
    ${PART_SELECT}
    WHERE co.stock_qty < 10
    ORDER BY co.stock_qty, co.name
`;

/* Cancelled orders don't count, those parts went back on the shelf. */
export const SQL_BEST_SELLERS: string = `
    SELECT co.component_id, co.name, SUM(oi.quantity) AS sold
    FROM order_item oi
    JOIN orders o     ON o.order_id = oi.order_id
    JOIN component co ON co.component_id = oi.component_id
    WHERE o.status <> 'cancelled'
    GROUP BY co.component_id, co.name
    ORDER BY sold DESC, co.name
    LIMIT 5
`;

export function G12_get_BestSellers       (): Promise<DB_TBestSeller[]>   { return G12_query<DB_TBestSeller> (SQL_BEST_SELLERS);         }
export function G12_get_LowStock          (): Promise<DB_TPartRow[]>      { return G12_query<DB_TPartRow>    (SQL_LOW_STOCK);            }
export function G12_get_RecentPriceChanges(): Promise<DB_TPriceChange[]>  { return G12_query<DB_TPriceChange>(SQL_RECENT_PRICE_CHANGES); }
export function G12_calc_Totals           (): Promise<DB_TTotals>         { return G12_queryOne<DB_TTotals>  (SQL_TOTALS, []);           }

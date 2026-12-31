






import type { DB_TConn }                      from './.db';         // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query, G12_transaction }         from './.db';
import { PART_SELECT }                        from './shared';
import { G12_queryColumn, G12_queryMaybe }    from './shared';
import { G12_queryOne }                       from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PARTS:  what the shop sells                          │
 * └───────────────────────────────────────────────────────┘
 *
 * Categories, parts, the lists on the home page, reviews.
 * In the database a part is called COMPONENT.
 */




// ══════════════════════════════════════════════
// MARK: - Categories

export type DB_TCategoryCount = {
    category_id:    number;
    name:           string;
    parent_id:      null | number;
    part_count:     number;
    in_stock_count: number;
    child_names:    null | string;                          // 'Resistors|Capacitors'
};

export type DB_TCrumb     = { category_id: number;  name: string };
       type DB_TChildName = { parent_id:   number;  name: string };

/* The chain from the top-level category down to this one, for the breadcrumb. */
export const SQL_CATEGORY_PATH: string = `
    WITH RECURSIVE up AS (
      SELECT category_id, name, parent_id, 0 AS depth
      FROM category
      WHERE category_id = ?
      UNION ALL
      SELECT c.category_id, c.name, c.parent_id, up.depth + 1
      FROM category c
      JOIN up ON c.category_id = up.parent_id
    )
    SELECT category_id, name
    FROM up
    ORDER BY depth DESC
`;

export function G12_get_CategoryPath(categoryId: number): Promise<DB_TCrumb[]> { return G12_query<DB_TCrumb>(SQL_CATEGORY_PATH, [categoryId]); }


/* The direct children of each drawer, listed on its front. */
export const SQL_CHILD_NAMES: string = `
    SELECT ch.parent_id, ch.name
    FROM category ch
    JOIN category cat ON cat.category_id = ch.parent_id
    WHERE cat.parent_id IS NULL
    ORDER BY ch.category_id
`;

/* For every category under one parent (or every top-level one): how many parts sit anywhere in its subtree. */
export function G12_sqlCategoryDrawers(topLevel: boolean): string
{
    return `
    WITH RECURSIVE tree AS (
      SELECT category_id AS root_id, category_id
      FROM category
      UNION ALL
      SELECT t.root_id, c.category_id
      FROM tree t
      JOIN category c ON c.parent_id = t.category_id
    )
    SELECT cat.category_id, cat.name, cat.parent_id,
           COUNT(co.component_id) AS part_count,
           COUNT(CASE WHEN co.stock_qty > 0 THEN 1 END) AS in_stock_count
    FROM category cat
    JOIN tree t ON t.root_id = cat.category_id
    LEFT JOIN component co ON co.category_id = t.category_id
    WHERE ${topLevel ? 'cat.parent_id IS NULL' : 'cat.parent_id = ?'}
    GROUP BY cat.category_id, cat.name, cat.parent_id
    ORDER BY cat.category_id
    `;
}

/* The drawers inside one category. null ==> the top-level ones, and only those show the names of their children. */
export async function G12_get_CategoryDrawers(parentId: null | number): Promise<DB_TCategoryCount[]>
{
    if (parentId !== null) {
        const inner_drawers: DB_TCategoryCount[] = await G12_query<DB_TCategoryCount>(G12_sqlCategoryDrawers(false), [parentId]);

        for (const drawer of inner_drawers) {
            drawer.child_names = null;
        }
        return inner_drawers;
    }

    const [drawers, children]: [DB_TCategoryCount[], DB_TChildName[]] = await Promise.all([     // all ==> they run together
        G12_query<DB_TCategoryCount>(G12_sqlCategoryDrawers(true)),
        G12_query<DB_TChildName>    (SQL_CHILD_NAMES),
    ]);

    for (const drawer of drawers) {
        const names: string[] = [];

        for (const child of children) {
            if (child.parent_id === drawer.category_id) {
                names.push(child.name);
            }
        }
        if (names.length > 0) drawer.child_names = names.join('|');
        else                  drawer.child_names = null;
    }
    return drawers;
}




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
// MARK: - One part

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




// ══════════════════════════════════════════════
// MARK: - Reviews

export type DB_TReview = {
    customer_id: number;
    first_name:  string;
    last_name:   null | string;
    rating:      number;
    comment:     null | string;
};

export type DB_TRating = {
    review_count: number;
    avg_rating:   null | number;                            // null ==> no reviews yet
};

export type DB_TMyReview = {
    rating:  number;
    comment: null | string;
};

export const SQL_REVIEWS: string = `
    SELECT r.customer_id, u.first_name, u.last_name, r.rating, r.comment
    FROM review r
    JOIN users u ON u.user_id = r.customer_id
    WHERE r.component_id = ?
    ORDER BY r.rating DESC, u.first_name
`;

export const SQL_RATING: string = `
    SELECT COUNT(*) AS review_count, AVG(rating) AS avg_rating
    FROM review
    WHERE component_id = ?
`;

export const SQL_MY_REVIEW: string = `
    SELECT customer_id, rating, comment
    FROM review
    WHERE customer_id = ? AND component_id = ?
`;

export const SQL_REVIEW_INSERT: string = `
    INSERT INTO review (customer_id, component_id, rating, comment)
    VALUES (?, ?, ?, ?)
`;
export const SQL_REVIEW_UPDATE: string = `
    UPDATE review
    SET rating = ?, comment = ?
    WHERE customer_id = ? AND component_id = ?
`;
export const SQL_REVIEW_DELETE: string = `DELETE FROM review WHERE customer_id = ? AND component_id = ?`;

export function G12_get_PartReviews   (id: number): Promise<DB_TReview[]>  { return G12_query<DB_TReview>   (SQL_REVIEWS, [id]); }
export function G12_calc_RatingSummary(id: number): Promise<DB_TRating>    { return G12_queryOne<DB_TRating>(SQL_RATING,  [id]); }

export       function  G12_get_MyReview(customerId: number, componentId: number): Promise<undefined | DB_TMyReview>  { return G12_queryMaybe<DB_TMyReview>(SQL_MY_REVIEW,     [customerId, componentId]); }
export async function G12_delete_Review(customerId: number, componentId: number): Promise<void>                      { await  G12_query                   (SQL_REVIEW_DELETE, [customerId, componentId]); }

/* One review per customer per part: update the row if it's there, otherwise insert it. */
export function G12_save_Review(customerId: number, componentId: number, rating: number, comment: null | string): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
        const existing: unknown[] = await db.G12_query(SQL_MY_REVIEW, [customerId, componentId]);

        if (existing.length > 0) await db.G12_query(SQL_REVIEW_UPDATE, [rating, comment, customerId, componentId]);
        else                     await db.G12_query(SQL_REVIEW_INSERT, [customerId, componentId, rating, comment]);
    }
    return G12_transaction(work);
}

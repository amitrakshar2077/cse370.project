






import type { DB_TConn }                from '../lib/db';   // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TKind, DB_TPartRow }   from './parts';
import { query, transaction }           from '../lib/db';
import { SUBTYPES }                     from '../lib/subtypes';
import { PART_SELECT }                  from './shared';
import { queryColumn, queryMaybe }      from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  STAFF:  running the shop                             │
 * └───────────────────────────────────────────────────────┘
 *
 * Inventory, editing parts, restocks, suppliers.
 * The staff's list of orders is in orders.ts, and the refunds they decide are in tickets.ts.
 */




// ══════════════════════════════════════════════
// MARK: - Inventory

export type DB_TCategoryOption = {
    category_id: number;
    name:        string;
    parent_name: null | string;
};

export type DB_TComponentOption = { component_id: number;  name: string };
export type DB_TSupplierOption  = { supplier_id:  number;  name: string };

export const SQL_CATEGORY_OPTIONS: string = `
    SELECT c.category_id, c.name, p.name AS parent_name
    FROM category c
    LEFT JOIN category p ON p.category_id = c.parent_id
    ORDER BY c.category_id
`;
export const SQL_COMPONENT_OPTIONS: string = `SELECT component_id, name FROM component ORDER BY name`;

/* Every part, emptiest shelf first. lowOnly keeps the ones under 10. */
export function sqlInventory(lowOnly: boolean): string
{
    return `
    ${PART_SELECT}
    ${lowOnly ? 'WHERE co.stock_qty < 10' : ''}
    ORDER BY co.stock_qty, co.name
    `;
}

export function  categoryOptions():                 Promise<DB_TCategoryOption[]>   { return query<DB_TCategoryOption> (SQL_CATEGORY_OPTIONS);  }
export function componentOptions():                 Promise<DB_TComponentOption[]>  { return query<DB_TComponentOption>(SQL_COMPONENT_OPTIONS); }
export function        inventory(lowOnly: boolean): Promise<DB_TPartRow[]>          { return query<DB_TPartRow>        (sqlInventory(lowOnly)); }




// ══════════════════════════════════════════════
// MARK: - Adding and editing parts

export type DB_TComponentInput = {
    name:           string;
    price:          number;
    description:    null | string;
    package:        null | string;
    datasheet:      null | string;
    category_id:    number;
    alternative_of: null | number;
};

export const SQL_COMPONENT_INSERT: string = `
    INSERT INTO component (name, price, stock_qty, description, package, datasheet, category_id, alternative_of)
    VALUES (?, ?, 0, ?, ?, ?, ?, ?)
`;
export const SQL_COMPONENT_UPDATE: string = `
    UPDATE component
    SET name = ?, price = ?, description = ?, package = ?, datasheet = ?, category_id = ?, alternative_of = ?
    WHERE component_id = ?
`;

/* The values for the ? in the two commands above, in the same order. */
function componentValues(component: DB_TComponentInput): unknown[]
{
    return [
        component.name,
        component.price,
        component.description,
        component.package,
        component.datasheet,
        component.category_id,
        component.alternative_of,
    ];
}

/* For a resistor: INSERT INTO resistor (component_id, resistance, tolerance) VALUES (?, ?, ?) */
export function sqlSubtypeInsert(kind: DB_TKind): string
{
    let columns: string = 'component_id';
    let values:  string = '?';

    for (const field of SUBTYPES[kind].fields) {
        columns += ', ' + field.name;
        values  += ', ?';
    }
    return `
    INSERT INTO ${SUBTYPES[kind].table} (${columns})
    VALUES (${values})
    `;
}

/* A new part and its one subtype row go in together (disjoint, total specialization). Returns the new id. */
export function createComponent(component: DB_TComponentInput, kind: DB_TKind, sub: Record<string, string | number>): Promise<number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id:         number              = await db.insert(SQL_COMPONENT_INSERT, componentValues(component));
        const sub_values: (string | number)[] = [id];

        for (const field of SUBTYPES[kind].fields) {
            sub_values.push(sub[field.name]);
        }
        await db.query(sqlSubtypeInsert(kind), sub_values);
        return id;
    }
    return transaction(work);
}

/* A changed price is logged by the trigger trg_component_price_log, so there's nothing extra to do here. */
export async function updateComponent(id: number, component: DB_TComponentInput): Promise<void>
{
    await query(SQL_COMPONENT_UPDATE, [...componentValues(component), id]);
}




// ══════════════════════════════════════════════
// MARK: - Restocks

export type DB_TRestockRow = {
    component_id:   number;
    component_name: string;
    supplier_id:    number;
    supplier_name:  string;
    restock_date:   string;
    quantity:       number;
    staff_first:    string;
    staff_last:     null | string;
};

/* The start of the three lists below. */
const RESTOCK_SELECT: string = `
    SELECT rs.component_id, co.name AS component_name, rs.supplier_id, sp.name AS supplier_name,
           rs.restock_date, rs.quantity, u.first_name AS staff_first, u.last_name AS staff_last
    FROM restock rs
    JOIN component co ON co.component_id = rs.component_id
    JOIN supplier sp  ON sp.supplier_id  = rs.supplier_id
    JOIN users u      ON u.user_id       = rs.staff_id
`;
export const SQL_RECENT_RESTOCKS: string = `
    ${RESTOCK_SELECT}
    ORDER BY rs.restock_date DESC
    LIMIT 10
`;
export const SQL_PART_RESTOCKS: string = `
    ${RESTOCK_SELECT}
    WHERE rs.component_id = ?
    ORDER BY rs.restock_date DESC
`;
export const SQL_SUPPLIER_RESTOCKS: string = `
    ${RESTOCK_SELECT}
    WHERE rs.supplier_id = ?
    ORDER BY rs.restock_date DESC
`;

/* Only suppliers that can supply the part are offered when logging a restock. */
export const SQL_SUPPLIERS_OF_PART: string = `
    SELECT sp.supplier_id, sp.name
    FROM supplier_component sc
    JOIN supplier sp ON sp.supplier_id = sc.supplier_id
    WHERE sc.available_component = ?
    ORDER BY sp.name
`;

export function   recentRestocks():           Promise<DB_TRestockRow[]>      { return query<DB_TRestockRow>    (SQL_RECENT_RESTOCKS);         }
export function     partRestocks(id: number): Promise<DB_TRestockRow[]>      { return query<DB_TRestockRow>    (SQL_PART_RESTOCKS,     [id]); }
export function supplierRestocks(id: number): Promise<DB_TRestockRow[]>      { return query<DB_TRestockRow>    (SQL_SUPPLIER_RESTOCKS, [id]); }
export function  suppliersOfPart(id: number): Promise<DB_TSupplierOption[]>  { return query<DB_TSupplierOption>(SQL_SUPPLIERS_OF_PART, [id]); }


export const SQL_RESTOCK_INSERT: string = `
    INSERT INTO restock (component_id, supplier_id, restock_date, staff_id, quantity)
    VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?)
`;
export const SQL_STOCK_ADD: string = `
    UPDATE component
    SET stock_qty = stock_qty + ?
    WHERE component_id = ?
`;

/* The delivery is logged and the shelf count goes up together, or neither happens. */
export function recordRestock(componentId: number, supplierId: number, staffId: number, quantity: number): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
        await db.query(SQL_RESTOCK_INSERT, [componentId, supplierId, staffId, quantity]);
        await db.query(SQL_STOCK_ADD,      [quantity, componentId]);
    }
    return transaction(work);
}




// ══════════════════════════════════════════════
// MARK: - Suppliers

export type DB_TSupplier = {
    supplier_id:     number;
    name:            string;
    phone:           string;
    component_count: number;
};

export type DB_TBrand = {
    supplier_id: number;
    brand:       string;
};

export const SQL_SUPPLIERS: string = `
    SELECT sp.supplier_id, sp.name, sp.phone,
           (SELECT COUNT(*) FROM supplier_component sc WHERE sc.supplier_id = sp.supplier_id) AS component_count
    FROM supplier sp
    ORDER BY sp.name
`;

export const SQL_SUPPLIER: string = `
    SELECT sp.supplier_id, sp.name, sp.phone,
           (SELECT COUNT(*) FROM supplier_component sc WHERE sc.supplier_id = sp.supplier_id) AS component_count
    FROM supplier sp
    WHERE sp.supplier_id = ?
`;

export const SQL_ALL_BRANDS:      string = `SELECT supplier_id, brand FROM supplier_brand ORDER BY brand`;
export const SQL_SUPPLIER_BRANDS: string = `SELECT brand FROM supplier_brand WHERE supplier_id = ? ORDER BY brand`;

export const SQL_SUPPLIED_PARTS: string = `
    ${PART_SELECT}
    JOIN supplier_component sc ON sc.available_component = co.component_id
    WHERE sc.supplier_id = ?
    ORDER BY co.name
`;

export const SQL_UNSUPPLIED_PARTS: string = `
    SELECT co.component_id, co.name
    FROM component co
    WHERE co.component_id NOT IN (
      SELECT available_component FROM supplier_component WHERE supplier_id = ?
    )
    ORDER BY co.name
`;

export function suppliers      ():           Promise<DB_TSupplier[]>            { return query<DB_TSupplier>       (SQL_SUPPLIERS);                      }
export function supplier       (id: number): Promise<undefined | DB_TSupplier>  { return queryMaybe<DB_TSupplier>  (SQL_SUPPLIER,         [id]);          }
export function allBrands      ():           Promise<DB_TBrand[]>               { return query<DB_TBrand>          (SQL_ALL_BRANDS);                     }
export function supplierBrands (id: number): Promise<string[]>                  { return queryColumn               (SQL_SUPPLIER_BRANDS,  [id], 'brand'); }
export function   suppliedParts(id: number): Promise<DB_TPartRow[]>             { return query<DB_TPartRow>        (SQL_SUPPLIED_PARTS,   [id]);          }
export function unsuppliedParts(id: number): Promise<DB_TComponentOption[]>     { return query<DB_TComponentOption>(SQL_UNSUPPLIED_PARTS, [id]);          }


export const SQL_SUPPLIER_INSERT: string = `INSERT INTO supplier (name, phone) VALUES (?, ?)`;
export const SQL_SUPPLIER_UPDATE: string = `UPDATE supplier SET name = ?, phone = ? WHERE supplier_id = ?`;
export const SQL_BRAND_INSERT:    string = `INSERT INTO supplier_brand (supplier_id, brand) VALUES (?, ?)`;
export const SQL_BRANDS_CLEAR:    string = `DELETE FROM supplier_brand WHERE supplier_id = ?`;
export const SQL_SUPPLIES_INSERT: string = `INSERT INTO supplier_component (supplier_id, available_component) VALUES (?, ?)`;
export const SQL_SUPPLIES_DELETE: string = `DELETE FROM supplier_component WHERE supplier_id = ? AND available_component = ?`;

export async function        supplyPart(supplierId: number, componentId: number): Promise<void>  { await query(SQL_SUPPLIES_INSERT, [supplierId, componentId]); }
export async function stopSupplyingPart(supplierId: number, componentId: number): Promise<void>  { await query(SQL_SUPPLIES_DELETE, [supplierId, componentId]); }

/* Returns the new id. */
export function createSupplier(name: string, phone: string, brands: string[]): Promise<number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id: number = await db.insert(SQL_SUPPLIER_INSERT, [name, phone]);

        for (const brand of brands) {
            await db.query(SQL_BRAND_INSERT, [id, brand]);
        }
        return id;
    }
    return transaction(work);
}

/* The brand list is replaced as a whole: clear it, then insert the new one. */
export function updateSupplier(id: number, name: string, phone: string, brands: string[]): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
        await db.query(SQL_SUPPLIER_UPDATE, [name, phone, id]);
        await db.query(SQL_BRANDS_CLEAR,    [id]);

        for (const brand of brands) {
            await db.query(SQL_BRAND_INSERT, [id, brand]);
        }
    }
    return transaction(work);
}

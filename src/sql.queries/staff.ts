






import type { DB_TConn }                      from './.db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TKind, DB_TPartRow }         from './parts';
import type { DB_TError }                     from './shared';
import { G12_query, G12_transaction }         from './.db';
import { G12_save_Brand, G12_save_Company }   from './companies';
import { G12_save_Manufacturer }              from './companies';
import { PART_SELECT }                        from './shared';
import { G12_queryColumn, G12_queryMaybe }    from './shared';
import { SUBTYPES }                           from './.subtypes';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  STAFF:  running the shop                             │
 * └───────────────────────────────────────────────────────┘
 *
 * Inventory, editing parts, restocks, suppliers.
 * A supplier is a company, so its name is in COMPANY, and supplier_id is the same number as its company_id. See companies.ts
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
export function G12_sqlInventory(lowOnly: boolean): string
{
    return `
    ${PART_SELECT}
    ${lowOnly ? 'WHERE co.stock_qty < 10' : ''}
    ORDER BY co.stock_qty, co.name
    `;
}

export function  G12_get_CategoryOptions():                 Promise<DB_TCategoryOption[]>   { return G12_query<DB_TCategoryOption> (SQL_CATEGORY_OPTIONS);  }
export function G12_get_ComponentOptions():                 Promise<DB_TComponentOption[]>  { return G12_query<DB_TComponentOption>(SQL_COMPONENT_OPTIONS); }
export function        G12_get_Inventory(lowOnly: boolean): Promise<DB_TPartRow[]>          { return G12_query<DB_TPartRow>        (G12_sqlInventory(lowOnly)); }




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
    brand:          null | string;                          // names, not ids. A new name makes a new company
    manufacturer:   null | string;
};

export const SQL_COMPONENT_INSERT: string = `
    INSERT INTO component (name, price, stock_qty, description, package, datasheet, category_id, alternative_of, brand_id, manufacturer_id)
    VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
`;
export const SQL_COMPONENT_UPDATE: string = `
    UPDATE component
    SET name = ?, price = ?, description = ?, package = ?, datasheet = ?, category_id = ?, alternative_of = ?, brand_id = ?, manufacturer_id = ?
    WHERE component_id = ?
`;

/* The values for the ? in the two commands above, in the same order. Saves the brand and the manufacturer first, to get their ids. */
async function G12_componentValues(db: DB_TConn, component: DB_TComponentInput): Promise<unknown[]>
{
    const brand_id:        null | number = await        G12_save_Brand(db, component.brand);
    const manufacturer_id: null | number = await G12_save_Manufacturer(db, component.manufacturer);

    return [
        component.name,
        component.price,
        component.description,
        component.package,
        component.datasheet,
        component.category_id,
        component.alternative_of,
        brand_id,
        manufacturer_id,
    ];
}

/* For a resistor: INSERT INTO resistor (component_id, resistance, tolerance) VALUES (?, ?, ?) */
export function G12_sqlSubtypeInsert(kind: DB_TKind): string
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
export function G12_create_Component(component: DB_TComponentInput, kind: DB_TKind, sub: Record<string, string | number>): Promise<number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id:         number              = await db.G12_insert(SQL_COMPONENT_INSERT, await G12_componentValues(db, component));
        const sub_values: (string | number)[] = [id];

        for (const field of SUBTYPES[kind].fields) {
            sub_values.push(sub[field.name]);
        }
        await db.G12_query(G12_sqlSubtypeInsert(kind), sub_values);
        return id;
    }
    return G12_transaction(work);
}

/* A changed price is logged by the trigger trg_component_price_log, so there's nothing extra to do here. */
export function G12_update_Component(id: number, component: DB_TComponentInput): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
        const values: unknown[] = await G12_componentValues(db, component);
        await db.G12_query(SQL_COMPONENT_UPDATE, [...values, id]);
    }
    return G12_transaction(work);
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
    SELECT rs.component_id, co.name AS component_name, rs.supplier_id, c.name AS supplier_name,
           rs.restock_date, rs.quantity, u.first_name AS staff_first, u.last_name AS staff_last
    FROM restock rs
    JOIN component co ON co.component_id = rs.component_id
    JOIN company c    ON c.company_id    = rs.supplier_id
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
    SELECT sc.supplier_id, c.name
    FROM supplier_component sc
    JOIN company c ON c.company_id = sc.supplier_id
    WHERE sc.available_component = ?
    ORDER BY c.name
`;

export function   G12_get_RecentRestocks():           Promise<DB_TRestockRow[]>      { return G12_query<DB_TRestockRow>    (SQL_RECENT_RESTOCKS);         }
export function     G12_get_PartRestocks(id: number): Promise<DB_TRestockRow[]>      { return G12_query<DB_TRestockRow>    (SQL_PART_RESTOCKS,     [id]); }
export function G12_get_SupplierRestocks(id: number): Promise<DB_TRestockRow[]>      { return G12_query<DB_TRestockRow>    (SQL_SUPPLIER_RESTOCKS, [id]); }
export function  G12_get_SuppliersOfPart(id: number): Promise<DB_TSupplierOption[]>  { return G12_query<DB_TSupplierOption>(SQL_SUPPLIERS_OF_PART, [id]); }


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
export function G12_record_Restock(componentId: number, supplierId: number, staffId: number, quantity: number): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
        await db.G12_query(SQL_RESTOCK_INSERT, [componentId, supplierId, staffId, quantity]);
        await db.G12_query(SQL_STOCK_ADD,      [quantity, componentId]);
    }
    return G12_transaction(work);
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
    SELECT sp.supplier_id, c.name, sp.phone,
           (SELECT COUNT(*) FROM supplier_component sc WHERE sc.supplier_id = sp.supplier_id) AS component_count
    FROM supplier sp
    JOIN company c ON c.company_id = sp.supplier_id
    ORDER BY c.name
`;

export const SQL_SUPPLIER: string = `
    SELECT sp.supplier_id, c.name, sp.phone,
           (SELECT COUNT(*) FROM supplier_component sc WHERE sc.supplier_id = sp.supplier_id) AS component_count
    FROM supplier sp
    JOIN company c ON c.company_id = sp.supplier_id
    WHERE sp.supplier_id = ?
`;

export const SQL_ALL_BRANDS: string = `
    SELECT sb.supplier_id, c.name AS brand
    FROM supplier_brand sb
    JOIN company c ON c.company_id = sb.brand_id
    ORDER BY c.name
`;
export const SQL_SUPPLIER_BRANDS: string = `
    SELECT c.name AS brand
    FROM supplier_brand sb
    JOIN company c ON c.company_id = sb.brand_id
    WHERE sb.supplier_id = ?
    ORDER BY c.name
`;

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

export function G12_get_Suppliers      ():           Promise<DB_TSupplier[]>            { return G12_query<DB_TSupplier>       (SQL_SUPPLIERS);                      }
export function G12_get_Supplier       (id: number): Promise<undefined | DB_TSupplier>  { return G12_queryMaybe<DB_TSupplier>  (SQL_SUPPLIER,         [id]);          }
export function G12_get_AllBrands      ():           Promise<DB_TBrand[]>               { return G12_query<DB_TBrand>          (SQL_ALL_BRANDS);                     }
export function G12_get_SupplierBrands (id: number): Promise<string[]>                  { return G12_queryColumn               (SQL_SUPPLIER_BRANDS,  [id], 'brand'); }
export function   G12_get_SuppliedParts(id: number): Promise<DB_TPartRow[]>             { return G12_query<DB_TPartRow>        (SQL_SUPPLIED_PARTS,   [id]);          }
export function G12_get_UnsuppliedParts(id: number): Promise<DB_TComponentOption[]>     { return G12_query<DB_TComponentOption>(SQL_UNSUPPLIED_PARTS, [id]);          }


export const SQL_SUPPLIER_INSERT: string = `INSERT INTO supplier (supplier_id, phone) VALUES (?, ?)`;
export const SQL_SUPPLIER_UPDATE: string = `UPDATE supplier SET phone = ? WHERE supplier_id = ?`;
export const SQL_COMPANY_RENAME:  string = `UPDATE company SET name = ? WHERE company_id = ?`;
export const SQL_BRAND_INSERT:    string = `INSERT IGNORE INTO supplier_brand (supplier_id, brand_id) VALUES (?, ?)`;
export const SQL_BRANDS_CLEAR:    string = `DELETE FROM supplier_brand WHERE supplier_id = ?`;
export const SQL_SUPPLIES_INSERT: string = `INSERT INTO supplier_component (supplier_id, available_component) VALUES (?, ?)`;
export const SQL_SUPPLIES_DELETE: string = `DELETE FROM supplier_component WHERE supplier_id = ? AND available_component = ?`;

export async function        G12_supply_Part(supplierId: number, componentId: number): Promise<void>  { await G12_query(SQL_SUPPLIES_INSERT, [supplierId, componentId]); }
export async function G12_stopSupplying_Part(supplierId: number, componentId: number): Promise<void>  { await G12_query(SQL_SUPPLIES_DELETE, [supplierId, componentId]); }

/* Which brands this supplier sells. A brand that nobody typed before becomes a new company. */
async function G12_supplierBrandsSave(db: DB_TConn, supplierId: number, brands: string[]): Promise<void>
{
    for (const brand of brands) {
        const brand_id: null | number = await G12_save_Brand(db, brand);
        await db.G12_query(SQL_BRAND_INSERT, [supplierId, brand_id]);
    }
}

/* Runs it in a transaction. null ==> a unique key said no, so the name is already taken. */
async function G12_unlessTaken<T>(work: (db: DB_TConn) => Promise<T>): Promise<null | T>
{
    try {
        return await G12_transaction(work);                 // keep the await, without it the catch below never sees the error
    }
    catch (error: unknown) {
        const db_error: DB_TError = error as DB_TError;

        if (db_error.code !== 'ER_DUP_ENTRY') {
            throw error;
        }
        return null;
    }
}

/* Returns the id, or null if there already is a supplier with that name. It's fine if a brand has that name, then that company is both from now on. */
export function G12_create_Supplier(name: string, phone: string, brands: string[]): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id: number = await G12_save_Company(db, name);

        await db.G12_query(SQL_SUPPLIER_INSERT, [id, phone]);
        await G12_supplierBrandsSave(db, id, brands);
        return id;
    }
    return G12_unlessTaken<number>(work);
}

/* Returns the id, or null if another company has that name. The brand list is replaced as a whole: clear it, then insert the new one. */
export function G12_update_Supplier(id: number, name: string, phone: string, brands: string[]): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        await db.G12_query(SQL_COMPANY_RENAME,  [name, id]);
        await db.G12_query(SQL_SUPPLIER_UPDATE, [phone, id]);
        await db.G12_query(SQL_BRANDS_CLEAR,    [id]);
        await G12_supplierBrandsSave(db, id, brands);
        return id;
    }
    return G12_unlessTaken<number>(work);
}

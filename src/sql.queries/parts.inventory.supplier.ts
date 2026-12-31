






import type { DB_TConn }                      from './.db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TPartRow }                   from './parts';
import type { DB_TComponentOption }           from './parts.inventory';
import { G12_query, G12_transaction }         from './.db';
import { G12_save_Brand, G12_save_Company }   from './companies';
import { PART_SELECT }                        from './shared';
import { G12_is_already_there }               from './shared';
import { G12_queryColumn, G12_queryMaybe }    from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SUPPLIERS:  who the shop buys its parts from         │
 * └───────────────────────────────────────────────────────┘
 *
 * A supplier is a company, so its name is in COMPANY, and supplier_id is the same number as its company_id. See companies.ts
 * It has a list of brands that it sells, and a list of our parts that it can deliver.
 * The deliveries themselves are in parts.inventory.restock.ts
 */




// ══════════════════════════════════════════════
// MARK: - Reading them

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




// ══════════════════════════════════════════════
// MARK: - What they can deliver

export const SQL_SUPPLIES_INSERT: string = `INSERT INTO supplier_component (supplier_id, available_component) VALUES (?, ?)`;
export const SQL_SUPPLIES_DELETE: string = `DELETE FROM supplier_component WHERE supplier_id = ? AND available_component = ?`;

export async function        G12_supply_Part(supplierId: number, componentId: number): Promise<void>  { await G12_query(SQL_SUPPLIES_INSERT, [supplierId, componentId]); }
export async function G12_stopSupplying_Part(supplierId: number, componentId: number): Promise<void>  { await G12_query(SQL_SUPPLIES_DELETE, [supplierId, componentId]); }




// ══════════════════════════════════════════════
// MARK: - Adding and editing them

/*
 * G12_supplierBrandsSave()     which brands this supplier sells. A brand that nobody typed before becomes a new company
 *
 * G12_create_Supplier()        returns the id. null ==> there already is a supplier with that name
 *                              It's fine if a brand has that name, then that company is both from now on
 * G12_update_Supplier()        returns the id. null ==> another company has that name
 *                              The list of brands is replaced as a whole: clear it, then add the new one
 *
 * Both end in the same try and catch. MariaDB gives an error if the name is taken, and we turn that error into null.
 * Keep the await in "return await", without it the catch never sees the error.
 */

export const SQL_SUPPLIER_INSERT: string = `INSERT INTO supplier (supplier_id, phone) VALUES (?, ?)`;
export const SQL_SUPPLIER_UPDATE: string = `UPDATE supplier SET phone = ? WHERE supplier_id = ?`;
export const SQL_COMPANY_RENAME:  string = `UPDATE company SET name = ? WHERE company_id = ?`;
export const SQL_BRAND_INSERT:    string = `INSERT IGNORE INTO supplier_brand (supplier_id, brand_id) VALUES (?, ?)`;
export const SQL_BRANDS_CLEAR:    string = `DELETE FROM supplier_brand WHERE supplier_id = ?`;

async function G12_supplierBrandsSave(db: DB_TConn, supplierId: number, brands: string[]): Promise<void>
{
    for (const brand of brands) {
        const brand_id: null | number = await G12_save_Brand(db, brand);
        await db.G12_query(SQL_BRAND_INSERT, [supplierId, brand_id]);
    }
}

export async function G12_create_Supplier(name: string, phone: string, brands: string[]): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        const id: number = await G12_save_Company(db, name);

        await db.G12_query(SQL_SUPPLIER_INSERT, [id, phone]);
        await G12_supplierBrandsSave(db, id, brands);
        return id;
    }

    try {
        return await G12_transaction(work);
    }
    catch (error: unknown) {
        if (G12_is_already_there(error)) return null;
        throw error;
    }
}

export async function G12_update_Supplier(id: number, name: string, phone: string, brands: string[]): Promise<null | number>
{
    async function work(db: DB_TConn): Promise<number>
    {
        await db.G12_query(SQL_COMPANY_RENAME,  [name, id]);
        await db.G12_query(SQL_SUPPLIER_UPDATE, [phone, id]);
        await db.G12_query(SQL_BRANDS_CLEAR,    [id]);
        await G12_supplierBrandsSave(db, id, brands);
        return id;
    }

    try {
        return await G12_transaction(work);
    }
    catch (error: unknown) {
        if (G12_is_already_there(error)) return null;
        throw error;
    }
}

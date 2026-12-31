






import type { DB_TConn }     from './.db';                  // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_queryColumn }   from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  COMPANIES:  brands, manufacturers and suppliers      │
 * └───────────────────────────────────────────────────────┘
 *
 * All three are companies, and one company can be all of them. Texas Instruments is a brand and a manufacturer.
 * So its name is saved once, in COMPANY. The tables BRAND, MANUFACTURER and SUPPLIER only say what it is:
 *
 *      COMPANY             10, 'Texas Instruments'
 *      BRAND               10
 *      MANUFACTURER        10
 *
 * It's the same idea as USERS with CUSTOMER, STAFF and EDUCATOR.
 *
 * Nobody makes a company by hand. The staff type a name in the form of a part or a supplier:
 *
 * 1. G12_save_Company() looks for that name, and makes a new company if there is none.
 * 2. G12_save_Brand() or G12_save_Manufacturer() writes down that it's a brand or a manufacturer too, if that isn't known yet.
 * 3. They give back the id, and the part or the supplier saves that.
 *
 * What a supplier has more, like the phone number, is in parts.inventory.supplier.ts
 */




// ══════════════════════════════════════════════
// MARK: - Names, to pick from in a form

export const SQL_BRAND_NAMES: string = `
    SELECT c.name
    FROM brand b
    JOIN company c ON c.company_id = b.company_id
    ORDER BY c.name
`;
export const SQL_MANUFACTURER_NAMES: string = `
    SELECT c.name
    FROM manufacturer m
    JOIN company c ON c.company_id = m.company_id
    ORDER BY c.name
`;

export function        G12_get_BrandNames(): Promise<string[]>  { return G12_queryColumn(SQL_BRAND_NAMES,        [], 'name'); }
export function G12_get_ManufacturerNames(): Promise<string[]>  { return G12_queryColumn(SQL_MANUFACTURER_NAMES, [], 'name'); }




// ══════════════════════════════════════════════
// MARK: - Saving

/*
 * If the name is already there, this adds nothing, and LAST_INSERT_ID() gives us the id of the old one.
 * MariaDB compares the names, not us. For it 'yageo' and 'Yageo' are the same.
 */
export const SQL_COMPANY_SAVE: string = `
    INSERT INTO company (name) VALUES (?)
    ON DUPLICATE KEY UPDATE company_id = LAST_INSERT_ID(company_id)
`;

/* IGNORE ==> it's fine if it already is one */
export const SQL_BRAND_SAVE:        string = `INSERT IGNORE INTO brand (company_id) VALUES (?)`;
export const SQL_MANUFACTURER_SAVE: string = `INSERT IGNORE INTO manufacturer (company_id) VALUES (?)`;

/* db is from G12_transaction(), so the company is only saved if the part or the supplier is saved too. */
export function G12_save_Company(db: DB_TConn, name: string): Promise<number> { return db.G12_insert(SQL_COMPANY_SAVE, [name]); }

/* null ==> the field was empty */
export async function G12_save_Brand(db: DB_TConn, name: null | string): Promise<null | number>
{
    if (name === null) return null;

    const id: number = await G12_save_Company(db, name);
    await db.G12_query(SQL_BRAND_SAVE, [id]);
    return id;
}

export async function G12_save_Manufacturer(db: DB_TConn, name: null | string): Promise<null | number>
{
    if (name === null) return null;

    const id: number = await G12_save_Company(db, name);
    await db.G12_query(SQL_MANUFACTURER_SAVE, [id]);
    return id;
}

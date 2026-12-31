






import type { DB_TConn }                from './.db';       // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query, G12_transaction }   from './.db';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  RESTOCK:  a supplier delivers more of a part         │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. The staff pick a supplier of the part: G12_get_SuppliersOfPart()
 * 2. G12_record_Restock() writes down the delivery, and the stock goes up.
 * 3. The lists show who logged which delivery, and when.
 */




// ══════════════════════════════════════════════
// MARK: - The lists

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

export type DB_TSupplierOption = { supplier_id: number;  name: string };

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




// ══════════════════════════════════════════════
// MARK: - A new delivery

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

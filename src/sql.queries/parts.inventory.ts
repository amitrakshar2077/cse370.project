






import type { DB_TPartRow }   from './parts';               // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query }          from './.db';
import { PART_SELECT }        from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  INVENTORY:  what is on the shelves, for the staff    │
 * └───────────────────────────────────────────────────────┘
 *
 * This file only reads: the list of all parts, and the choices in the forms of the staff.
 *
 *      parts.inventory.update.ts       adding and editing parts
 *      parts.inventory.restock.ts      new deliveries, the stock goes up
 *      parts.inventory.supplier.ts     the suppliers, and what they can deliver
 *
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

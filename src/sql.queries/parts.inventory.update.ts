






import type { DB_TConn }           from './.db';            // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TKind }           from './parts';
import { G12_transaction }         from './.db';
import { G12_save_Brand }          from './companies';
import { G12_save_Manufacturer }   from './companies';
import { SUBTYPES }                from './.subtypes';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  INVENTORY UPDATE:  adding and editing parts          │
 * └───────────────────────────────────────────────────────┘
 *
 *      G12_create_Component()      a new part. It starts with 0 in stock
 *      G12_update_Component()      changes a part, but never its stock
 *
 * The stock only goes up with a delivery, in parts.inventory.restock.ts
 */




// ══════════════════════════════════════════════
// MARK: - For both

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




// ══════════════════════════════════════════════
// MARK: - Adding a part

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




// ══════════════════════════════════════════════
// MARK: - Editing a part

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

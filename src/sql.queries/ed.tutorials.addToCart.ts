






import type { DB_TConn }                                    from './.db';       // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TCartId }                                  from './cart';
import { G12_transaction }                                  from './.db';
import { SQL_CART_FIND, SQL_CART_INSERT, SQL_CART_LOCK }    from './cart';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  "ADD ALL TO CART":  for tutorials and projects       │
 * └───────────────────────────────────────────────────────┘
 *
 * Everything a tutorial or a project needs, on top of what is already in the cart. A part without enough stock is left out.
 * A project can be built more than once, so its quantities are multiplied.
 */




// ══════════════════════════════════════════════
// MARK: - "Add all to cart"

type DB_TList = 'tutorial' | 'project';

type DB_TListSource = {
    from:     string;                                       // the table with the parts
    id:       string;                                       // its column for the tutorial or project
    quantity: string;
};

type DB_TShortId = { component_id: number };

const LISTS: Record<DB_TList, DB_TListSource> = {
    tutorial: { from: 'tutorial_components', id: 'tutorial_id', quantity: 'li.quantity'     },
    project:  { from: 'requires',            id: 'project_id',  quantity: 'li.quantity * ?' },
};

/* The parts that don't have enough stock. */
export function G12_sqlCartAllShort(list: DB_TList): string
{
    const source: DB_TListSource = LISTS[list];

    return `
    SELECT li.component_id
    FROM ${source.from} li
    JOIN component co      ON co.component_id = li.component_id
    LEFT JOIN cart ca      ON ca.customer_id = ?
    LEFT JOIN cart_item ci ON ci.cart_id = ca.cart_id AND ci.component_id = li.component_id
    WHERE li.${source.id} = ? AND COALESCE(ci.quantity, 0) + ${source.quantity} > co.stock_qty
    `;
}

/* All the others go into the cart. */
export function G12_sqlCartAddAll(list: DB_TList): string
{
    const source: DB_TListSource = LISTS[list];

    return `
    INSERT INTO cart_item (cart_id, component_id, quantity)
    SELECT ca.cart_id, li.component_id, ${source.quantity}
    FROM ${source.from} li
    JOIN component co      ON co.component_id = li.component_id
    JOIN cart ca           ON ca.customer_id = ?
    LEFT JOIN cart_item ci ON ci.cart_id = ca.cart_id AND ci.component_id = li.component_id
    WHERE li.${source.id} = ? AND COALESCE(ci.quantity, 0) + ${source.quantity} <= co.stock_qty
    ON DUPLICATE KEY UPDATE quantity = cart_item.quantity + VALUES(quantity)
    `;
}

/* Returns the ids of the parts that were left out. `times` is the value for the ? in source.quantity, a tutorial has none. */
function G12_addListTo_Cart(list: DB_TList, customerId: number, id: number, times: number[]): Promise<number[]>
{
    async function work(db: DB_TConn): Promise<number[]>
    {
        await db.G12_query(SQL_CART_LOCK, [customerId]);

        const carts: DB_TCartId[] = await db.G12_query<DB_TCartId>(SQL_CART_FIND, [customerId]);
        if (carts.length === 0) {
            await db.G12_insert(SQL_CART_INSERT, [customerId]);
        }

        const short_parts: DB_TShortId[] = await db.G12_query<DB_TShortId>(G12_sqlCartAllShort(list), [          customerId, id, ...times]);
                                           await db.G12_query             (G12_sqlCartAddAll(list),   [...times, customerId, id, ...times]);
        const short_ids:   number[]      = [];

        for (const part of short_parts) {
            short_ids.push(part.component_id);
        }
        return short_ids;
    }
    return G12_transaction(work);
}

export function G12_addTutorialTo_Cart(customerId: number, tutorialId: number):                Promise<number[]>  { return G12_addListTo_Cart('tutorial', customerId, tutorialId, []);       }
export function G12_addProjectTo_Cart (customerId: number, projectId: number, builds: number): Promise<number[]>  { return G12_addListTo_Cart('project',  customerId, projectId,  [builds]); }

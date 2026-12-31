






import { G12_query }   from './.db';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  CATEGORIES:  the drawers that the parts are in       │
 * └───────────────────────────────────────────────────────┘
 *
 * A category can be inside another category (parent_id), and that one inside another. null ==> it's at the top.
 *
 *      the breadcrumb      from a category up to the top:                 G12_get_CategoryPath()
 *      the drawers         the categories inside one, with their counts:  G12_get_CategoryDrawers()
 *
 * The list of parts in a category is in search.ts, because it has the same filters as the search page.
 */




// ══════════════════════════════════════════════
// MARK: - Types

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




// ══════════════════════════════════════════════
// MARK: - The breadcrumb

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




// ══════════════════════════════════════════════
// MARK: - The drawers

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

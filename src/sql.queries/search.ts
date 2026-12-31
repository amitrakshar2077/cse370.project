






import type { DB_TKind, DB_TPartRow }        from './parts';            // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TProjectLink }              from './ed.projects';
import type { DB_TTutorialLink }             from './ed.tutorials';
import type { SUBTYPE_TField, SUBTYPE_THow } from './.subtypes';
import { G12_query }                         from './.db';
import { PART_SELECT }                       from './shared';
import { KINDS, SUBTYPES }                   from './.subtypes';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SEARCH:  finding, filtering and sorting parts        │
 * └───────────────────────────────────────────────────────┘
 *
 * The search page and the category pages both show a list of parts, with the same filters and the same "Sort by".
 * So both use G12_find_Parts():
 *
 * 1. DB_TPlace says where to look: in a category, or for a word, or in the whole shop.
 * 2. G12_found_make() makes the first piece of the SQL from that. It's called `found`, and has every part of that place.
 * 3. G12_filters_make() makes the WHERE, only from the filters that somebody picked.
 * 4. G12_get_PartChoices() counts what is in `found`, so the page only offers filters that can find something.
 *
 * Tutorials and projects are searched too, at the bottom of this file.
 */




// ══════════════════════════════════════════════
// MARK: - Types

export type DB_TSortKey = 'in-stock' | 'name' | 'price-asc' | 'price-desc' | 'stock' | 'sold' | 'used';

export type DB_TPlace = {
    category_id: null | number;                             // this category and everything below it,  null ==> all of them
    term:        string;                                    // '' ==> no word to look for
};

export type DB_TFilters = {
    kind:      null | DB_TKind;
    package:   null | string;
    price_min: null | number;
    price_max: null | number;
    in_stock:  boolean;
    lowest:    boolean;                                     // only parts that were never cheaper than today
    specs:     Record<string, number | string>;             // { voltage: 25 },  only columns of `kind`
};

export type DB_TFoundPart = DB_TPartRow & {
    sold:    number;                                        // how many were ordered, without the cancelled orders
    used_in: number;                                        // how many projects need it
};

/* One thing that somebody can pick in a filter. */
export type DB_TChoice = {
    field: string;                                          // 'kind', 'package', or a column of a kind like 'voltage'
    value: string;                                          // numbers are text here too, '25.0'
    parts: number;                                          // how many parts have it
};

export type DB_TFoundTutorial = DB_TTutorialLink & {
    first_name: string;
    last_name:  null | string;
};

/* A piece of SQL, together with the values for its ?s. */
type DB_TPiece = {
    sql:    string;
    params: unknown[];
};




// ══════════════════════════════════════════════
// MARK: - Helpers

/* Only these strings can reach ORDER BY. The visitor picks a key, never SQL. */
const ORDER_BY: Record<DB_TSortKey, string> = {
    'in-stock':   'stock_qty = 0, name',
    'name':       'name',
    'price-asc':  'price, name',
    'price-desc': 'price DESC, name',
    'stock':      'stock_qty DESC, name',
    'sold':       'sold DESC, name',
    'used':       'used_in DESC, name',
};

const COMPARE: Record<SUBTYPE_THow, string> = { is: '=', min: '>=', max: '<=' };

export function G12_isSortKey(value: null | string): value is DB_TSortKey { return value !== null && Object.hasOwn(ORDER_BY, value); }

/* For LIKE. % ==> anything can be before and after the word. The % and _ that somebody typed are only letters, so they get a \ */
function G12_like_make(term: string): string { return '%' + term.toLowerCase().replace(/[\\%_]/g, '\\$&') + '%'; }

/* Every part of the place, before any filter. Lowercase on both sides, so the search ignores case. */
function G12_found_make(place: DB_TPlace): DB_TPiece
{
    const params: unknown[] = [];
    const where:  string[]  = [];
    let   tree:   string    = '';

    if (place.category_id !== null) {
        tree = `
    sub AS (
      SELECT category_id FROM category WHERE category_id = ?
      UNION ALL
      SELECT c.category_id FROM category c JOIN sub ON c.parent_id = sub.category_id
    ),`;
        where.push('co.category_id IN (SELECT category_id FROM sub)');
        params.push(place.category_id);
    }
    if (place.term !== '') {
        const like: string = G12_like_make(place.term);

        where.push(`(LOWER(co.name) LIKE ? OR LOWER(co.description) LIKE ?
        OR LOWER(co.package) LIKE ? OR LOWER(cat.name) LIKE ?)`);
        params.push(like, like, like, like);
    }

    const sql: string = `
    WITH RECURSIVE${tree}
    found AS (
      ${PART_SELECT.trim().replace(/\n/g, '\n  ')}
      ${where.length > 0 ? 'WHERE ' + where.join('\n        AND ') : ''}
    )`;
    return { sql: sql, params: params };
}

/* The names of the columns come from SUBTYPES, never from the visitor. */
function G12_filters_make(filters: DB_TFilters): DB_TPiece
{
    const params: unknown[] = [];
    const where:  string[]  = [];

    function add(condition: string, value: unknown): void
    {
        where.push(condition);
        params.push(value);
    }

    if (filters.kind      !== null) add('kind = ?',    filters.kind);
    if (filters.package   !== null) add('package = ?', filters.package);
    if (filters.price_min !== null) add('price >= ?',  filters.price_min);
    if (filters.price_max !== null) add('price <= ?',  filters.price_max);

    if (filters.kind !== null) {
        for (const field of SUBTYPES[filters.kind].fields) {
            if (Object.hasOwn(filters.specs, field.name)) add(`${field.name} ${COMPARE[field.how]} ?`, filters.specs[field.name]);
        }
    }
    if (filters.in_stock) where.push('stock_qty > 0');

    // It must have changed at least once. Otherwise every part with one price would be "the cheapest ever".
    if (filters.lowest) {
        where.push('EXISTS (SELECT 1 FROM price_history ph WHERE ph.component_id = found.component_id)');
        where.push('NOT EXISTS (SELECT 1 FROM price_history ph WHERE ph.component_id = found.component_id AND ph.old_price < found.price)');
    }

    return {
        sql:    (where.length > 0) ? 'WHERE ' + where.join('\n      AND ') : '',
        params: params,
    };
}




// ══════════════════════════════════════════════
// MARK: - Parts

function G12_parts_command(place: DB_TPlace, filters: DB_TFilters, sort: DB_TSortKey): DB_TPiece
{
    const found: DB_TPiece = G12_found_make(place);
    const where: DB_TPiece = G12_filters_make(filters);

    const sql: string = `${found.sql}
    SELECT found.*,
           (SELECT COALESCE(SUM(oi.quantity), 0)
            FROM order_item oi
            JOIN orders o ON o.order_id = oi.order_id
            WHERE oi.component_id = found.component_id AND o.status <> 'cancelled') AS sold,
           (SELECT COUNT(*)
            FROM requires rq
            WHERE rq.component_id = found.component_id) AS used_in
    FROM found
    ${where.sql}
    ORDER BY ${ORDER_BY[sort]}
    `;
    return { sql: sql, params: [...found.params, ...where.params] };        // in the same order as the ?s
}

/* One SELECT for each filter, all of them put together with UNION ALL. */
function G12_choices_command(place: DB_TPlace): DB_TPiece
{
    const found:   DB_TPiece = G12_found_make(place);
    const columns: string[]  = ['kind', 'package'];
    const counts:  string[]  = [];

    for (const kind of KINDS) {
        for (const field of SUBTYPES[kind].fields) {
            columns.push(field.name);
        }
    }
    for (const column of columns) {
        counts.push(`SELECT '${column}' AS field, CAST(${column} AS CHAR) AS value, COUNT(*) AS parts FROM found WHERE ${column} IS NOT NULL GROUP BY ${column}`);
    }

    const sql: string = `${found.sql}
    ${counts.join('\n    UNION ALL\n    ')}
    `;
    return { sql: sql, params: found.params };
}

export function G12_sqlFindParts  (place: DB_TPlace, filters: DB_TFilters, sort: DB_TSortKey): string { return G12_parts_command(place, filters, sort).sql; }
export function G12_sqlPartChoices(place: DB_TPlace):                                          string { return G12_choices_command(place).sql;              }

export function G12_find_Parts(place: DB_TPlace, filters: DB_TFilters, sort: DB_TSortKey): Promise<DB_TFoundPart[]>
{
    const command: DB_TPiece = G12_parts_command(place, filters, sort);
    return G12_query<DB_TFoundPart>(command.sql, command.params);
}

/* Counted before the filters. So after picking one package, the other packages can still be picked. */
export function G12_get_PartChoices(place: DB_TPlace): Promise<DB_TChoice[]>
{
    const command: DB_TPiece = G12_choices_command(place);
    return G12_query<DB_TChoice>(command.sql, command.params);
}




// ══════════════════════════════════════════════
// MARK: - Tutorials and projects

/* In the title, the text, or the name of a part that it needs. The ones with the word in the title come first. */
export const SQL_FIND_TUTORIALS: string = `
    SELECT t.tutorial_id, t.title, u.first_name, u.last_name
    FROM tutorial t
    JOIN users u ON u.user_id = t.educator_id
    WHERE LOWER(t.title) LIKE ? OR LOWER(t.content) LIKE ?
       OR t.tutorial_id IN (SELECT tc.tutorial_id
                            FROM tutorial_components tc
                            JOIN component co ON co.component_id = tc.component_id
                            WHERE LOWER(co.name) LIKE ?)
    ORDER BY LOWER(t.title) LIKE ? DESC, t.title
`;

/* In the title, a step, or the name of a part that it needs. */
export const SQL_FIND_PROJECTS: string = `
    SELECT p.project_id, p.title, p.difficulty
    FROM project p
    WHERE LOWER(p.title) LIKE ?
       OR p.project_id IN (SELECT ps.project_id FROM project_step ps WHERE LOWER(ps.step) LIKE ?)
       OR p.project_id IN (SELECT rq.project_id
                           FROM requires rq
                           JOIN component co ON co.component_id = rq.component_id
                           WHERE LOWER(co.name) LIKE ?)
    ORDER BY LOWER(p.title) LIKE ? DESC, p.title
`;

export function G12_find_Tutorials(term: string): Promise<DB_TFoundTutorial[]> { return G12_query<DB_TFoundTutorial>(SQL_FIND_TUTORIALS, Array(4).fill(G12_like_make(term))); }
export function G12_find_Projects (term: string): Promise<DB_TProjectLink[]>   { return G12_query<DB_TProjectLink>  (SQL_FIND_PROJECTS,  Array(4).fill(G12_like_make(term))); }

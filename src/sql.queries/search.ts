






import type { DB_TKind, DB_TPartRow }        from './parts';            // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TProjectLink }              from './ed.projects';
import type { DB_TTutorialLink }             from './ed.tutorials';
import type { SUBTYPE_THow }                 from './.subtypes';
import { G12_query }                         from './.db';
import { PART_SELECT }                       from './shared';
import { KINDS, SUBTYPES }                   from './.subtypes';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SEARCH:  finding, filtering and sorting parts        │
 * └───────────────────────────────────────────────────────┘
 *
 * The search page and the category pages both show a list of parts, with the same filters and the same "Sort by".
 * So both use G12_find_Parts().
 *
 * Everywhere else the SQL is a fixed text. Here it can't be, because we don't know which filters somebody will pick.
 * So we put it together from pieces. For the word "led", only parts up to ৳50, cheapest first, it becomes:
 *
 *      WITH RECURSIVE found AS (                                           1. G12_make_Found()
 *          SELECT ... FROM component co ...
 *          WHERE LOWER(co.name) LIKE '%led%' ...
 *      )
 *      SELECT found.*, ... AS sold, ... AS used_in FROM found              2. SQL_FOUND_PARTS
 *      WHERE price <= 50                                                   3. G12_make_FilterWhere()
 *      ORDER BY price, name                                                4. ORDER_BY
 *
 * "WITH found AS (...)" gives the result of a SELECT a name. After that we can use found like a table.
 * In the real SQL there is a ? in place of '%led%' and 50. index.ts says why.
 *
 * The filters should only offer what is really there, so G12_get_PartChoices() counts what is in found.
 * Tutorials and projects are searched too, at the bottom of this file.
 */




// ══════════════════════════════════════════════
// MARK: - Types

/*
 * DB_TSortKey              what somebody can pick in "Sort by"
 * DB_TPlace                where to look: in a category, or for a word, or in the whole shop
 * DB_TFilters              what somebody picked in the filters. null ==> nothing
 * DB_TFoundPart            one part in the list
 * DB_TChoice               one thing that somebody can pick in a filter
 * DB_TFoundTutorial        one tutorial in the list
 * DB_TCommand              a piece of SQL, together with the values for its ?s
 * DB_TWhere                the conditions of a WHERE, while we are still collecting them
 */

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

export type DB_TChoice = {
    field: string;                                          // 'kind', 'package', or a column of a kind like 'voltage'
    value: string;                                          // numbers are text here too, '25.0'
    parts: number;                                          // how many parts have it
};

export type DB_TFoundTutorial = DB_TTutorialLink & {
    first_name: string;
    last_name:  null | string;
};

type DB_TCommand = {
    sql:    string;
    params: unknown[];
};

type DB_TWhere = {
    conditions: string[];                                   // ['price >= ?', 'price <= ?']
    params:     unknown[];                                  // [10, 50]
};




// ══════════════════════════════════════════════
// MARK: - Sorting

/*
 * ORDER_BY                 the SQL for each key. The visitor only picks a key, so nothing that they typed can get into the SQL
 *                          'stock_qty = 0' is 0 for parts that we have, and 1 for the others. So the ones we have come first
 * G12_isSortKey()          is this text one of the keys?
 */

const ORDER_BY: Record<DB_TSortKey, string> = {
    'in-stock':   'stock_qty = 0, name',
    'name':       'name',
    'price-asc':  'price, name',
    'price-desc': 'price DESC, name',
    'stock':      'stock_qty DESC, name',
    'sold':       'sold DESC, name',
    'used':       'used_in DESC, name',
};

export function G12_isSortKey(value: null | string): value is DB_TSortKey { return value !== null && Object.hasOwn(ORDER_BY, value); }




// ══════════════════════════════════════════════
// MARK: - Helpers

/*
 * G12_add_Condition()      adds one condition, and the values for the ?s in it. So the two lists always fit together
 * G12_make_WhereText()     ['price >= ?', 'price <= ?']  ==>  'WHERE price >= ? AND price <= ?'.  No conditions ==> no WHERE at all
 * G12_make_LikeText()      'LED'  ==>  '%led%'.  In LIKE, % means that anything can be there
 *                          If somebody types a % or a _ it's only a letter, so it gets a \ in front
 * G12_indent_Sql()         moves a piece 2 spaces to the right. Only for the eyes, pages show this SQL
 */

function G12_add_Condition(where: DB_TWhere, condition: string, values: unknown[]): void
{
    where.conditions.push(condition);
    where.params.push(...values);
}

function G12_make_WhereText(where: DB_TWhere): string
{
    if (where.conditions.length === 0) {
        return '';
    }
    return 'WHERE ' + where.conditions.join('\n      AND ');
}

function G12_make_LikeText(term: string): string { return '%' + term.toLowerCase().replace(/[\\%_]/g, '\\$&') + '%'; }
function G12_indent_Sql   (sql: string):  string { return sql.trim().replace(/\n/g, '\n  ');                          }




// ══════════════════════════════════════════════
// MARK: - 1. Every part of the place

/*
 * SQL_CATEGORY_TREE        sub is the category, and every category below it. It starts with one, and keeps adding the children until there are none left
 * SQL_IS_IN_CATEGORY       the part is in one of those
 * SQL_HAS_WORD             the word is in the name, the description, the package or the category. LOWER() ==> capital letters don't matter
 *
 * G12_make_Found()         "WITH found AS (...)", every part of the place, before any filter
 */

const SQL_CATEGORY_TREE: string = `
    sub AS (
      SELECT category_id FROM category WHERE category_id = ?
      UNION ALL
      SELECT c.category_id FROM category c JOIN sub ON c.parent_id = sub.category_id
    ),`;

const SQL_IS_IN_CATEGORY: string = `co.category_id IN (SELECT category_id FROM sub)`;

const SQL_HAS_WORD: string = `(LOWER(co.name) LIKE ? OR LOWER(co.description) LIKE ?
      OR LOWER(co.package) LIKE ? OR LOWER(cat.name) LIKE ?)`;

function G12_make_Found(place: DB_TPlace): DB_TCommand
{
    const where: DB_TWhere = { conditions: [], params: [] };
    let   tree:  string    = '';

    if (place.category_id !== null) {
        tree = SQL_CATEGORY_TREE;
        G12_add_Condition(where, SQL_IS_IN_CATEGORY, [place.category_id]);          // its ? is in the tree
    }
    if (place.term !== '') {
        const like: string = G12_make_LikeText(place.term);
        G12_add_Condition(where, SQL_HAS_WORD, [like, like, like, like]);
    }

    const sql: string = `
    WITH RECURSIVE${tree}
    found AS (
      ${G12_indent_Sql(PART_SELECT)}
      ${G12_indent_Sql(G12_make_WhereText(where))}
    )`;
    return { sql: sql, params: where.params };
}




// ══════════════════════════════════════════════
// MARK: - 2. The filters

/*
 * COMPARE                  what a pick means:  exactly 25,  25 or more,  25 or less. SUBTYPES says which one, for every column
 * SQL_PRICE_CHANGED        the price has changed at least once. Without this, every part with only one price would be "the cheapest ever"
 * SQL_NEVER_CHEAPER        no old price is below the price of today
 *
 * G12_add_SpecFilters()    the filters that only one kind has, like the voltage of a capacitor
 *                          The names of the columns come from SUBTYPES, never from the visitor
 * G12_make_FilterWhere()   one condition for every filter that somebody picked
 */

const COMPARE: Record<SUBTYPE_THow, string> = { is: '=', min: '>=', max: '<=' };

const SQL_PRICE_CHANGED: string = `EXISTS (SELECT 1 FROM price_history ph WHERE ph.component_id = found.component_id)`;
const SQL_NEVER_CHEAPER: string = `NOT EXISTS (SELECT 1 FROM price_history ph WHERE ph.component_id = found.component_id AND ph.old_price < found.price)`;

function G12_add_SpecFilters(where: DB_TWhere, kind: DB_TKind, specs: Record<string, number | string>): void
{
    for (const field of SUBTYPES[kind].fields) {
        if (Object.hasOwn(specs, field.name)) {
            const condition: string = field.name + ' ' + COMPARE[field.how] + ' ?';         // 'voltage >= ?'
            G12_add_Condition(where, condition, [specs[field.name]]);
        }
    }
}

function G12_make_FilterWhere(filters: DB_TFilters): DB_TCommand
{
    const where: DB_TWhere = { conditions: [], params: [] };

    if (filters.kind      !== null) G12_add_Condition  (where, 'kind = ?',        [filters.kind]);
    if (filters.package   !== null) G12_add_Condition  (where, 'package = ?',     [filters.package]);
    if (filters.price_min !== null) G12_add_Condition  (where, 'price >= ?',      [filters.price_min]);
    if (filters.price_max !== null) G12_add_Condition  (where, 'price <= ?',      [filters.price_max]);
    if (filters.kind      !== null) G12_add_SpecFilters(where, filters.kind, filters.specs);
    if (filters.in_stock)           G12_add_Condition  (where, 'stock_qty > 0',   []);
    if (filters.lowest)             G12_add_Condition  (where, SQL_PRICE_CHANGED, []);
    if (filters.lowest)             G12_add_Condition  (where, SQL_NEVER_CHEAPER, []);

    return { sql: G12_make_WhereText(where), params: where.params };
}




// ══════════════════════════════════════════════
// MARK: - Search

/*
 * SQL_FOUND_PARTS          everything in found, and two more numbers: how many were sold, and how many projects use it
 *
 * G12_make_PartsCommand()  puts the pieces together. The values have to be in the same order as the ?s: first the ones in found, then the filters
 * G12_sqlFindParts()       only the SQL, for "SQL behind this page"
 * G12_find_Parts()         runs it
 */

const SQL_FOUND_PARTS: string = `
    SELECT found.*,
           (SELECT COALESCE(SUM(oi.quantity), 0)
            FROM order_item oi
            JOIN orders o ON o.order_id = oi.order_id
            WHERE oi.component_id = found.component_id AND o.status <> 'cancelled') AS sold,
           (SELECT COUNT(*)
            FROM requires rq
            WHERE rq.component_id = found.component_id) AS used_in
    FROM found`;

function G12_make_PartsCommand(place: DB_TPlace, filters: DB_TFilters, sort: DB_TSortKey): DB_TCommand
{
    const found: DB_TCommand = G12_make_Found(place);
    const where: DB_TCommand = G12_make_FilterWhere(filters);

    const sql: string = `${found.sql}${SQL_FOUND_PARTS}
    ${where.sql}
    ORDER BY ${ORDER_BY[sort]}
    `;
    return { sql: sql, params: [...found.params, ...where.params] };
}

export function G12_sqlFindParts(place: DB_TPlace, filters: DB_TFilters, sort: DB_TSortKey): string { return G12_make_PartsCommand(place, filters, sort).sql; }

export function G12_find_Parts(place: DB_TPlace, filters: DB_TFilters, sort: DB_TSortKey): Promise<DB_TFoundPart[]>
{
    const command: DB_TCommand = G12_make_PartsCommand(place, filters, sort);
    return G12_query<DB_TFoundPart>(command.sql, command.params);
}




// ══════════════════════════════════════════════
// MARK: - What the filters can offer

/*
 * It counts before the filters. So after somebody picks one package, they can still pick another one.
 *
 * G12_get_FilterColumns()      kind, package, and the columns of all six kinds
 * G12_sqlCountColumn()         a SELECT that counts one column:  how many parts are 'THT', how many are 'SMD', ...
 * G12_make_ChoicesCommand()    one of those for every column. UNION ALL puts their rows into one list
 * G12_sqlPartChoices()         only the SQL, for "SQL behind this page"
 * G12_get_PartChoices()        runs it
 */

function G12_get_FilterColumns(): string[]
{
    const columns: string[] = ['kind', 'package'];

    for (const kind of KINDS) {
        for (const field of SUBTYPES[kind].fields) {
            columns.push(field.name);
        }
    }
    return columns;
}

function G12_sqlCountColumn(column: string): string { return `SELECT '${column}' AS field, CAST(${column} AS CHAR) AS value, COUNT(*) AS parts FROM found WHERE ${column} IS NOT NULL GROUP BY ${column}`; }

function G12_make_ChoicesCommand(place: DB_TPlace): DB_TCommand
{
    const found:  DB_TCommand = G12_make_Found(place);
    const counts: string[]    = [];

    for (const column of G12_get_FilterColumns()) {
        counts.push(G12_sqlCountColumn(column));
    }

    const sql: string = `${found.sql}
    ${counts.join('\n    UNION ALL\n    ')}
    `;
    return { sql: sql, params: found.params };
}

export function G12_sqlPartChoices(place: DB_TPlace): string { return G12_make_ChoicesCommand(place).sql; }

export function G12_get_PartChoices(place: DB_TPlace): Promise<DB_TChoice[]>
{
    const command: DB_TCommand = G12_make_ChoicesCommand(place);
    return G12_query<DB_TChoice>(command.sql, command.params);
}




// ══════════════════════════════════════════════
// MARK: - Tutorials and projects

/*
 * SQL_FIND_TUTORIALS       the word is in the title, the text, or the name of a part that it needs
 * SQL_FIND_PROJECTS        the word is in the title, a step, or the name of a part that it needs
 *                          In both, the ones with the word in the title come first. That's the last LIKE, in ORDER BY
 */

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

export function G12_find_Tutorials(term: string): Promise<DB_TFoundTutorial[]>
{
    const like: string = G12_make_LikeText(term);
    return G12_query<DB_TFoundTutorial>(SQL_FIND_TUTORIALS, [like, like, like, like]);
}

export function G12_find_Projects(term: string): Promise<DB_TProjectLink[]>
{
    const like: string = G12_make_LikeText(term);
    return G12_query<DB_TProjectLink>(SQL_FIND_PROJECTS, [like, like, like, like]);
}

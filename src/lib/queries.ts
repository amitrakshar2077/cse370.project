// Every SQL statement the site runs lives here. Each page shows the statements it used,
// so the SQL can be read next to the result it produced.
// The statements run unchanged on MariaDB/MySQL and on PostgreSQL (see db.ts), so they
// avoid dialect-only syntax such as <=>, GROUP_CONCAT and backtick-quoted names.
import { query } from './db';

export type Kind = 'Resistor' | 'Capacitor' | 'IC' | 'Microcontroller' | 'Sensor' | 'Module';

export interface CategoryCount {
  category_id: number;
  name: string;
  parent_id: number | null;
  part_count: number;
  in_stock_count: number;
  child_names: string | null;
}

export interface Crumb {
  category_id: number;
  name: string;
}

export interface PartRow {
  component_id: number;
  name: string;
  price: number;
  stock_qty: number;
  package: string | null;
  category_id: number;
  category_name: string;
  kind: Kind;
  resistance: number | null;
  tolerance: number | null;
  capacitance: number | null;
  voltage: number | null;
  pin_count: number | null;
  ic_family: string | null;
  architecture: string | null;
  clock_mhz: number | null;
  sensor_type: string | null;
  op_voltage: string | null;
  interface: string | null;
  input_voltage: string | null;
}

export interface PartDetail extends PartRow {
  description: string | null;
  datasheet: string | null;
  alternative_of: number | null;
}

export interface Pin {
  pin_no: number;
  label: string;
  function: string;
}

export interface PriceChange {
  component_id: number;
  name: string;
  changed_at: string;
  old_price: number;
  new_price: number;
}

/* ---------- Categories ---------- */

// For every category under one parent (or every top-level one): how many parts sit
// anywhere in its subtree.
export function sqlCategoryDrawers(topLevel: boolean) {
  return `WITH RECURSIVE tree AS (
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
ORDER BY cat.category_id`;
}

// The direct children of each drawer, listed on its front.
export const SQL_CHILD_NAMES = `SELECT ch.parent_id, ch.name
FROM category ch
JOIN category cat ON cat.category_id = ch.parent_id
WHERE cat.parent_id IS NULL
ORDER BY ch.category_id`;

export async function categoryDrawers(parentId: number | null) {
  const topLevel = parentId === null;
  const [drawers, children] = await Promise.all([
    query<CategoryCount>(sqlCategoryDrawers(topLevel), topLevel ? [] : [parentId]),
    // only the large top-level drawers show their children's names
    topLevel ? query<{ parent_id: number; name: string }>(SQL_CHILD_NAMES) : Promise.resolve([]),
  ]);
  for (const d of drawers) {
    const names = children.filter((c) => c.parent_id === d.category_id).map((c) => c.name);
    d.child_names = names.length ? names.join('|') : null;
  }
  return drawers;
}

// The chain from the top-level category down to this one, for the breadcrumb.
export const SQL_CATEGORY_PATH = `WITH RECURSIVE up AS (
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
ORDER BY depth DESC`;

export const categoryPath = (categoryId: number) =>
  query<Crumb>(SQL_CATEGORY_PATH, [categoryId]);

/* ---------- Components ---------- */

// The subtype comes from whichever specialization table has a row (disjoint, total).
const PART_SELECT = `SELECT co.component_id, co.name, co.price, co.stock_qty, co.package,
       co.category_id, cat.name AS category_name,
       CASE
         WHEN r.component_id  IS NOT NULL THEN 'Resistor'
         WHEN ca.component_id IS NOT NULL THEN 'Capacitor'
         WHEN i.component_id  IS NOT NULL THEN 'IC'
         WHEN m.component_id  IS NOT NULL THEN 'Microcontroller'
         WHEN s.component_id  IS NOT NULL THEN 'Sensor'
         WHEN mo.component_id IS NOT NULL THEN 'Module'
       END AS kind,
       r.resistance, r.tolerance, ca.capacitance, ca.voltage,
       i.pin_count, i.ic_family, m.architecture, m.clock_mhz,
       s.sensor_type, s.op_voltage, mo.interface, mo.input_voltage
FROM component co
JOIN category cat             ON cat.category_id = co.category_id
LEFT JOIN resistor r          ON r.component_id  = co.component_id
LEFT JOIN capacitor ca        ON ca.component_id = co.component_id
LEFT JOIN ic i                ON i.component_id  = co.component_id
LEFT JOIN microcontroller m   ON m.component_id  = co.component_id
LEFT JOIN sensor s            ON s.component_id  = co.component_id
LEFT JOIN module mo           ON mo.component_id = co.component_id`;

export type SortKey = 'name' | 'price-asc' | 'price-desc' | 'stock';

// Only these strings can reach ORDER BY; user input picks a key, never SQL.
const ORDER_BY: Record<SortKey, string> = {
  name: 'co.name ASC',
  'price-asc': 'co.price ASC, co.name ASC',
  'price-desc': 'co.price DESC, co.name ASC',
  stock: 'co.stock_qty DESC, co.name ASC',
};

export const isSortKey = (v: string | null): v is SortKey => !!v && v in ORDER_BY;

export function sqlPartsInCategory(sort: SortKey, inStockOnly: boolean) {
  return `WITH RECURSIVE sub AS (
  SELECT category_id FROM category WHERE category_id = ?
  UNION ALL
  SELECT c.category_id FROM category c JOIN sub ON c.parent_id = sub.category_id
)
${PART_SELECT}
WHERE co.category_id IN (SELECT category_id FROM sub)${inStockOnly ? '\n  AND co.stock_qty > 0' : ''}
ORDER BY ${ORDER_BY[sort]}`;
}

export const partsInCategory = (categoryId: number, sort: SortKey, inStockOnly: boolean) =>
  query<PartRow>(sqlPartsInCategory(sort, inStockOnly), [categoryId]);

// LOWER() on both sides: MariaDB's LIKE ignores case, PostgreSQL's doesn't.
export const SQL_SEARCH = `${PART_SELECT}
WHERE LOWER(co.name) LIKE ? OR LOWER(co.description) LIKE ?
   OR LOWER(co.package) LIKE ? OR LOWER(cat.name) LIKE ?
ORDER BY co.stock_qty = 0, co.name`;

export function searchParts(term: string) {
  const like = `%${term.toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c)}%`;
  return query<PartRow>(SQL_SEARCH, [like, like, like, like]);
}

export const SQL_PART = `SELECT d.*, co.description, co.datasheet, co.alternative_of
FROM (
${PART_SELECT.replace(/^/gm, '  ')}
) AS d
JOIN component co ON co.component_id = d.component_id
WHERE d.component_id = ?`;

export async function part(id: number) {
  const rows = await query<PartDetail>(SQL_PART, [id]);
  return rows[0];
}

export const SQL_IMAGES = `SELECT image FROM component_image WHERE component_id = ? ORDER BY image`;
export const partImages = (id: number) =>
  query<{ image: string }>(SQL_IMAGES, [id]).then((rows) => rows.map((r) => r.image));

export const SQL_PINS = `SELECT pin_no, label, function
FROM pin
WHERE component_id = ?
ORDER BY pin_no`;
export const partPins = (id: number) => query<Pin>(SQL_PINS, [id]);

export const SQL_PRICE_HISTORY = `SELECT component_id, changed_at, old_price, new_price
FROM price_history
WHERE component_id = ?
ORDER BY changed_at DESC`;
export const partPriceHistory = (id: number) =>
  query<Omit<PriceChange, 'name'>>(SQL_PRICE_HISTORY, [id]);

// Parts listed as an alternative to this one, plus the part this one is an alternative to.
export const SQL_ALTERNATIVES = `${PART_SELECT}
WHERE co.alternative_of = ?
   OR co.component_id = (SELECT alternative_of FROM component WHERE component_id = ?)
ORDER BY co.price`;
export const partAlternatives = (id: number) => query<PartRow>(SQL_ALTERNATIVES, [id, id]);

/* ---------- Home page lists ---------- */

export const SQL_RECENT_PRICE_CHANGES = `SELECT ph.component_id, co.name, ph.changed_at, ph.old_price, ph.new_price
FROM price_history ph
JOIN component co ON co.component_id = ph.component_id
ORDER BY ph.changed_at DESC
LIMIT 5`;
export const recentPriceChanges = () => query<PriceChange>(SQL_RECENT_PRICE_CHANGES);

export const SQL_LOW_STOCK = `${PART_SELECT}
WHERE co.stock_qty < 10
ORDER BY co.stock_qty, co.name`;
export const lowStock = () => query<PartRow>(SQL_LOW_STOCK);

export const SQL_TOTALS = `SELECT
  (SELECT COUNT(*) FROM component) AS parts,
  (SELECT COUNT(*) FROM category)  AS categories`;
export const totals = () =>
  query<{ parts: number; categories: number }>(SQL_TOTALS).then((r) => r[0]);

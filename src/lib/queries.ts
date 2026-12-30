// Every SQL statement the site runs lives here. Each page shows the statements it used,
// so the SQL can be read next to the result it produced.
import { randomBytes } from 'node:crypto';
import { query, transaction } from './db';
import { SUBTYPES } from './subtypes';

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

// Lowercase on both sides, so the search ignores case.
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

/* ---------- Accounts and sessions ---------- */
// Roles come from the specialization tables: a CUSTOMER row, a STAFF row, or both.
// session.ts makes the tokens and cookies; passwords arrive here already hashed.

export interface Actor {
  user_id: number;
  first_name: string;
  last_name: string | null;
  email: string;
  is_staff: boolean;
  is_customer: boolean;
  is_educator: boolean;
  /** Different parts in their cart, for the header: five of one part count once. */
  cart_count: number;
}

interface ActorRow extends Omit<Actor, 'is_staff' | 'is_customer' | 'is_educator'> {
  staff_rows: number;
  customer_rows: number;
  educator_rows: number;
}

export const SQL_ACTOR = `SELECT u.user_id, u.first_name, u.last_name, u.email,
       (SELECT COUNT(*) FROM staff s    WHERE s.user_id = u.user_id) AS staff_rows,
       (SELECT COUNT(*) FROM customer c WHERE c.user_id = u.user_id) AS customer_rows,
       (SELECT COUNT(*) FROM educator e WHERE e.user_id = u.user_id) AS educator_rows,
       (SELECT COUNT(*)
          FROM cart ca JOIN cart_item ci ON ci.cart_id = ca.cart_id
         WHERE ca.customer_id = u.user_id) AS cart_count
FROM user_session se
JOIN users u ON u.user_id = se.user_id
WHERE se.token_hash = ? AND se.expires_at > CURRENT_TIMESTAMP`;

const toActor = ({ staff_rows, customer_rows, educator_rows, ...u }: ActorRow): Actor => ({
  ...u,
  is_staff: staff_rows > 0,
  is_customer: customer_rows > 0,
  is_educator: educator_rows > 0,
});

export async function actorBySession(tokenHash: string) {
  const rows = await query<ActorRow>(SQL_ACTOR, [tokenHash]);
  return rows[0] ? toActor(rows[0]) : null;
}

export const SQL_USER_BY_LOGIN = `SELECT user_id, password
FROM users
WHERE email = ? OR username = ?`;
// A username never contains "@", so one text can't match two different users.
export const userByLogin = (login: string) =>
  query<{ user_id: number; password: string }>(SQL_USER_BY_LOGIN, [login, login]).then((r) => r[0]);

export const SQL_SESSION_CLEANUP = `DELETE FROM user_session WHERE expires_at <= CURRENT_TIMESTAMP`;
export const SQL_SESSION_DELETE = `DELETE FROM user_session WHERE token_hash = ?`;
export const SQL_SESSION_INSERT = `INSERT INTO user_session (token_hash, user_id, expires_at)
VALUES (?, ?, CURRENT_TIMESTAMP + INTERVAL '7' DAY)`;

export function createSession(tokenHash: string, userId: number, oldTokenHash: string | null) {
  return transaction(async (db) => {
    await db.query(SQL_SESSION_CLEANUP);
    if (oldTokenHash) await db.query(SQL_SESSION_DELETE, [oldTokenHash]);
    await db.query(SQL_SESSION_INSERT, [tokenHash, userId]);
  });
}
export const deleteSession = (tokenHash: string) => query(SQL_SESSION_DELETE, [tokenHash]);

export const SQL_USER_INSERT = `INSERT INTO users (first_name, last_name, username, email, password)
VALUES (?, ?, ?, ?, ?)`;
export const SQL_CUSTOMER_INSERT = `INSERT INTO customer (user_id) VALUES (?)`;

/** Adds the user and their CUSTOMER row together. Returns the new id, or which of the two unique columns is taken. */
export async function registerCustomer(u: { first_name: string; last_name: string | null; username: string; email: string; password_hash: string }) {
  try {
    return await transaction(async (db) => {
      const id = await db.insert(SQL_USER_INSERT, [u.first_name, u.last_name, u.username, u.email, u.password_hash]);
      await db.query(SQL_CUSTOMER_INSERT, [id]);
      return id;
    });
  } catch (err) {
    // A unique key said no; the message names the key.
    const { code, message } = err as { code?: string; message: string };
    if (code === 'ER_DUP_ENTRY') return message.includes('uq_users_username') ? 'username' : 'email';
    throw err;
  }
}

/* ---------- Phone numbers ---------- */

export const PHONES_MAX = 5;
export const SQL_PHONES = `SELECT phone FROM user_phone WHERE user_id = ? ORDER BY phone`;
export const userPhones = (userId: number) =>
  query<{ phone: string }>(SQL_PHONES, [userId]).then((rows) => rows.map((r) => r.phone));

// Two quick clicks run one after the other, so neither gets past the limit.
export const SQL_USER_LOCK = `SELECT user_id FROM users WHERE user_id = ? FOR UPDATE`;
export const SQL_PHONE_INSERT = `INSERT INTO user_phone (user_id, phone) VALUES (?, ?)`;
export const SQL_PHONE_DELETE = `DELETE FROM user_phone WHERE user_id = ? AND phone = ?`;

export function addPhone(userId: number, phone: string): Promise<'ok' | 'have' | 'full'> {
  return transaction(async (db) => {
    await db.query(SQL_USER_LOCK, [userId]);
    const saved = await db.query<{ phone: string }>(SQL_PHONES, [userId]);
    if (saved.some((s) => s.phone === phone)) return 'have';
    if (saved.length >= PHONES_MAX) return 'full';
    await db.query(SQL_PHONE_INSERT, [userId, phone]);
    return 'ok';
  });
}
export const removePhone = (userId: number, phone: string) => query(SQL_PHONE_DELETE, [userId, phone]);

/* ---------- Educators ---------- */

export const SQL_EDUCATOR = `SELECT bio, expertise FROM educator WHERE user_id = ?`;
export const educator = (userId: number) =>
  query<{ bio: string | null; expertise: string }>(SQL_EDUCATOR, [userId]).then((r) => r[0]);

export const SQL_EDUCATOR_TUTORIALS = `SELECT tutorial_id, title FROM tutorial WHERE educator_id = ? ORDER BY title`;
export const educatorTutorials = (userId: number) =>
  query<{ tutorial_id: number; title: string }>(SQL_EDUCATOR_TUTORIALS, [userId]);

/* ---------- Tutorials ---------- */

export interface TutorialRow {
  tutorial_id: number;
  title: string;
  video_url: string | null;
  first_name: string;
  last_name: string | null;
  content: string;
  board: string | null; // the microcontroller it needs
  part_names: string | null; // its other parts, one on each line
  total: number;
  extra_total: number;
}

export const SQL_TUTORIALS = `SELECT t.tutorial_id, t.title, t.video_url, t.content, u.first_name, u.last_name,
       (SELECT MIN(co.name)
        FROM component_needed cn
        JOIN microcontroller m ON m.component_id = cn.component_id
        JOIN component co      ON co.component_id = cn.component_id
        WHERE cn.tutorial_id = t.tutorial_id) AS board,
       (SELECT GROUP_CONCAT(co.name ORDER BY co.price DESC, co.name SEPARATOR '\\n')
        FROM component_needed cn
        JOIN component co           ON co.component_id = cn.component_id
        LEFT JOIN microcontroller m ON m.component_id = cn.component_id
        WHERE cn.tutorial_id = t.tutorial_id AND m.component_id IS NULL) AS part_names,
       (SELECT COALESCE(SUM(cn.quantity * co.price), 0)
        FROM component_needed cn
        JOIN component co ON co.component_id = cn.component_id
        WHERE cn.tutorial_id = t.tutorial_id) AS total,
       (SELECT COALESCE(SUM(x.quantity * x.est_price), 0)
        FROM tutorial_extra x
        WHERE x.tutorial_id = t.tutorial_id) AS extra_total
FROM tutorial t
JOIN users u ON u.user_id = t.educator_id
ORDER BY t.title`;
export const tutorials = () => query<TutorialRow>(SQL_TUTORIALS);

export interface Tutorial extends Omit<TutorialRow, 'board' | 'part_names' | 'total' | 'extra_total'> {
  educator_id: number;
  expertise: string;
}

export const SQL_TUTORIAL = `SELECT t.tutorial_id, t.title, t.content, t.video_url, t.educator_id,
       u.first_name, u.last_name, e.expertise
FROM tutorial t
JOIN educator e ON e.user_id = t.educator_id
JOIN users u    ON u.user_id = e.user_id
WHERE t.tutorial_id = ?`;
export const tutorial = (id: number) => query<Tutorial>(SQL_TUTORIAL, [id]).then((r) => r[0]);

export const SQL_NEEDED_PARTS = `${PART_SELECT}
JOIN component_needed cn ON cn.component_id = co.component_id
WHERE cn.tutorial_id = ?
ORDER BY co.name`;
export const neededParts = (tutorialId: number) => query<PartRow>(SQL_NEEDED_PARTS, [tutorialId]);

// Never stored: the cost follows today's prices.
export interface CostRow {
  component_id: number;
  name: string;
  quantity: number;
  price: number;
  cost: number;
}
export const SQL_TUTORIAL_COST = `SELECT co.component_id, co.name, cn.quantity, co.price,
       cn.quantity * co.price AS cost
FROM component_needed cn
JOIN component co ON co.component_id = cn.component_id
WHERE cn.tutorial_id = ?
ORDER BY co.name`;
export const tutorialCost = (tutorialId: number) => query<CostRow>(SQL_TUTORIAL_COST, [tutorialId]);

// Things this shop doesn't sell, with a rough price from other shops. Not in the ER diagram.
export interface ExtraRow {
  item: string;
  quantity: number;
  est_price: number | null;
  est_cost: number | null;
}
export const SQL_TUTORIAL_EXTRAS = `SELECT item, quantity, est_price, quantity * est_price AS est_cost
FROM tutorial_extra
WHERE tutorial_id = ?
ORDER BY item`;
export const tutorialExtras = (tutorialId: number) => query<ExtraRow>(SQL_TUTORIAL_EXTRAS, [tutorialId]);

export const SQL_TUTORIAL_TOTAL = `SELECT (SELECT COALESCE(SUM(cn.quantity * co.price), 0)
        FROM component_needed cn
        JOIN component co ON co.component_id = cn.component_id
        WHERE cn.tutorial_id = t.tutorial_id) AS total,
       (SELECT COALESCE(SUM(x.quantity * x.est_price), 0)
        FROM tutorial_extra x
        WHERE x.tutorial_id = t.tutorial_id) AS extra_total
FROM tutorial t
WHERE t.tutorial_id = ?`;
export const tutorialTotal = (tutorialId: number) =>
  query<{ total: number; extra_total: number }>(SQL_TUTORIAL_TOTAL, [tutorialId]).then((r) => r[0]);

export const SQL_PART_TUTORIALS = `SELECT t.tutorial_id, t.title
FROM component_needed cn
JOIN tutorial t ON t.tutorial_id = cn.tutorial_id
WHERE cn.component_id = ?
ORDER BY t.title`;
export const partTutorials = (componentId: number) =>
  query<{ tutorial_id: number; title: string }>(SQL_PART_TUTORIALS, [componentId]);

// The page checks that the tutorial is the educator's own before it calls any of these.
export const SQL_VIDEO_UPDATE = `UPDATE tutorial SET video_url = ? WHERE tutorial_id = ?`;
export const setVideo = (tutorialId: number, url: string | null) => query(SQL_VIDEO_UPDATE, [url, tutorialId]);

export const SQL_NEEDED_INSERT = `INSERT INTO component_needed (tutorial_id, component_id, quantity) VALUES (?, ?, ?)`;
export async function needPart(tutorialId: number, componentId: number, quantity: number) {
  try {
    await query(SQL_NEEDED_INSERT, [tutorialId, componentId, quantity]);
  } catch (err) {
    // Already on the list, for example after a double click.
    if ((err as { code?: string }).code !== 'ER_DUP_ENTRY') throw err;
  }
}
export const SQL_NEEDED_UPDATE = `UPDATE component_needed SET quantity = ? WHERE tutorial_id = ? AND component_id = ?`;
export const setNeeded = (tutorialId: number, componentId: number, quantity: number) =>
  query(SQL_NEEDED_UPDATE, [quantity, tutorialId, componentId]);
export const SQL_NEEDED_DELETE = `DELETE FROM component_needed WHERE tutorial_id = ? AND component_id = ?`;
export const stopNeedingPart = (tutorialId: number, componentId: number) =>
  query(SQL_NEEDED_DELETE, [tutorialId, componentId]);

// Adding something that is already on the list changes its quantity and price.
export const SQL_EXTRA_SAVE = `INSERT INTO tutorial_extra (tutorial_id, item, quantity, est_price) VALUES (?, ?, ?, ?)
ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), est_price = VALUES(est_price)`;
export const saveExtra = (tutorialId: number, item: string, quantity: number, price: number) =>
  query(SQL_EXTRA_SAVE, [tutorialId, item, quantity, price]);
export const SQL_EXTRA_DELETE = `DELETE FROM tutorial_extra WHERE tutorial_id = ? AND item = ?`;
export const removeExtra = (tutorialId: number, item: string) => query(SQL_EXTRA_DELETE, [tutorialId, item]);

// FEATURES: the projects a tutorial shows, picked by its educator.
export const SQL_FEATURED_PROJECTS = `SELECT p.project_id, p.title, p.difficulty
FROM features f
JOIN project p ON p.project_id = f.project_id
WHERE f.tutorial_id = ?
ORDER BY p.title`;
export const featuredProjects = (tutorialId: number) => query<ProjectLink>(SQL_FEATURED_PROJECTS, [tutorialId]);

export const SQL_PROJECT_OPTIONS = `SELECT project_id, title, difficulty FROM project ORDER BY title`;
export const projectOptions = () => query<ProjectLink>(SQL_PROJECT_OPTIONS);

export const SQL_FEATURE_INSERT = `INSERT INTO features (tutorial_id, project_id) VALUES (?, ?)`;
export async function featureProject(tutorialId: number, projectId: number) {
  try {
    await query(SQL_FEATURE_INSERT, [tutorialId, projectId]);
  } catch (err) {
    // Already on the list, for example after a double click.
    if ((err as { code?: string }).code !== 'ER_DUP_ENTRY') throw err;
  }
}
export const SQL_FEATURE_DELETE = `DELETE FROM features WHERE tutorial_id = ? AND project_id = ?`;
export const stopFeaturing = (tutorialId: number, projectId: number) => query(SQL_FEATURE_DELETE, [tutorialId, projectId]);

/* ---------- Projects ---------- */

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export interface ProjectLink {
  project_id: number;
  title: string;
  difficulty: Difficulty;
}

export interface ProjectRow extends ProjectLink {
  part_count: number;
  total_cost: number;
}
// total_cost is derived in the ER diagram, so it is worked out from today's prices, not stored.
export const SQL_PROJECTS = `SELECT p.project_id, p.title, p.difficulty,
       COUNT(rq.component_id) AS part_count,
       COALESCE(SUM(rq.quantity * co.price), 0) AS total_cost
FROM project p
LEFT JOIN requires rq  ON rq.project_id = p.project_id
LEFT JOIN component co ON co.component_id = rq.component_id
GROUP BY p.project_id, p.title, p.difficulty
ORDER BY FIELD(p.difficulty, 'Easy', 'Medium', 'Hard'), p.title`;
export const projects = () => query<ProjectRow>(SQL_PROJECTS);

export interface Project extends ProjectLink {
  circuit_diagram: string | null;
  based_on: number | null;
  based_on_title: string | null;
}
export const SQL_PROJECT = `SELECT p.project_id, p.title, p.difficulty, p.circuit_diagram, p.based_on, b.title AS based_on_title
FROM project p
LEFT JOIN project b ON b.project_id = p.based_on
WHERE p.project_id = ?`;
export const project = (id: number) => query<Project>(SQL_PROJECT, [id]).then((r) => r[0]);

export const SQL_PROJECTS_BASED_ON = `SELECT project_id, title, difficulty FROM project WHERE based_on = ? ORDER BY title`;
export const projectsBasedOn = (id: number) => query<ProjectLink>(SQL_PROJECTS_BASED_ON, [id]);

export const SQL_PROJECT_STEPS = `SELECT step FROM project_step WHERE project_id = ? ORDER BY step_no`;
export const projectSteps = (id: number) =>
  query<{ step: string }>(SQL_PROJECT_STEPS, [id]).then((rows) => rows.map((r) => r.step));

// A reusable tool is needed once, however many you build. Without a price it is not counted.
export const SQL_PROJECT_TOOLS = `SELECT x.item, x.quantity, x.est_price, x.quantity * x.est_price AS est_cost
FROM (
  SELECT tool AS item, quantity * IF(reusable, 1, ?) AS quantity, est_price
  FROM project_tool
  WHERE project_id = ?
) AS x
ORDER BY x.item`;
export const projectTools = (projectId: number, builds: number) => query<ExtraRow>(SQL_PROJECT_TOOLS, [builds, projectId]);

export const SQL_PROJECT_EXTRA_TOTAL = `SELECT COALESCE(SUM(quantity * IF(reusable, 1, ?) * est_price), 0) AS extra_total
FROM project_tool
WHERE project_id = ?`;
export const projectExtraTotal = (projectId: number, builds: number) =>
  query<{ extra_total: number }>(SQL_PROJECT_EXTRA_TOTAL, [builds, projectId]).then((r) => r[0].extra_total);

export const SQL_REQUIRED_PARTS = `${PART_SELECT}
JOIN requires rq ON rq.component_id = co.component_id
WHERE rq.project_id = ?
ORDER BY co.name`;
export const requiredParts = (projectId: number) => query<PartRow>(SQL_REQUIRED_PARTS, [projectId]);

export interface ProjectCostRow extends CostRow {
  year_ago_cost: number;
}
// What a part cost a year ago is the old price of the first change since then, or today's price if nothing changed.
// PRICE_HISTORY already saves every change, so this isn't stored again.
export const SQL_PROJECT_COST = `SELECT co.component_id, co.name, rq.quantity * ? AS quantity, co.price,
       rq.quantity * ? * co.price AS cost,
       rq.quantity * ? * COALESCE((SELECT ph.old_price
                                   FROM price_history ph
                                   WHERE ph.component_id = co.component_id
                                     AND ph.changed_at > CURRENT_TIMESTAMP - INTERVAL 1 YEAR
                                   ORDER BY ph.changed_at
                                   LIMIT 1), co.price) AS year_ago_cost
FROM requires rq
JOIN component co ON co.component_id = rq.component_id
WHERE rq.project_id = ?
ORDER BY co.name`;
export const projectCost = (projectId: number, builds: number) =>
  query<ProjectCostRow>(SQL_PROJECT_COST, [builds, builds, builds, projectId]);

export const SQL_PROJECT_TOTAL = `SELECT COALESCE(SUM(c.cost), 0) AS total, COALESCE(SUM(c.year_ago_cost), 0) AS year_ago_total
FROM (
${SQL_PROJECT_COST.replace(/\nORDER BY co\.name$/, '').replace(/^/gm, '  ')}
) AS c`;
export const projectTotal = (projectId: number, builds: number) =>
  query<{ total: number; year_ago_total: number }>(SQL_PROJECT_TOTAL, [builds, builds, builds, projectId]).then((r) => r[0]);

// The tutorials that feature a project, one row for each part they need.
export interface TutorialPart {
  tutorial_id: number;
  title: string;
  component_id: number | null;
  name: string | null;
  quantity: number | null;
}
export const SQL_PROJECT_TUTORIALS = `SELECT t.tutorial_id, t.title, co.component_id, co.name, cn.quantity
FROM features f
JOIN tutorial t               ON t.tutorial_id = f.tutorial_id
LEFT JOIN component_needed cn ON cn.tutorial_id = t.tutorial_id
LEFT JOIN component co        ON co.component_id = cn.component_id
WHERE f.project_id = ?
ORDER BY t.title, t.tutorial_id, co.name`;
export const projectTutorials = (projectId: number) => query<TutorialPart>(SQL_PROJECT_TUTORIALS, [projectId]);

export const SQL_PART_PROJECTS = `SELECT p.project_id, p.title, p.difficulty
FROM requires rq
JOIN project p ON p.project_id = rq.project_id
WHERE rq.component_id = ?
ORDER BY p.title`;
export const partProjects = (componentId: number) => query<ProjectLink>(SQL_PART_PROJECTS, [componentId]);

/* ---------- Reviews ---------- */

export interface Review {
  customer_id: number;
  first_name: string;
  last_name: string | null;
  rating: number;
  comment: string | null;
}

export const SQL_REVIEWS = `SELECT r.customer_id, u.first_name, u.last_name, r.rating, r.comment
FROM review r
JOIN users u ON u.user_id = r.customer_id
WHERE r.component_id = ?
ORDER BY r.rating DESC, u.first_name`;
export const partReviews = (id: number) => query<Review>(SQL_REVIEWS, [id]);

export const SQL_RATING = `SELECT COUNT(*) AS review_count, AVG(rating) AS avg_rating
FROM review
WHERE component_id = ?`;
export const ratingSummary = (id: number) =>
  query<{ review_count: number; avg_rating: number | null }>(SQL_RATING, [id]).then((r) => r[0]);

export const SQL_MY_REVIEW = `SELECT customer_id, rating, comment
FROM review
WHERE customer_id = ? AND component_id = ?`;
export const myReview = (customerId: number, componentId: number) =>
  query<{ rating: number; comment: string | null }>(SQL_MY_REVIEW, [customerId, componentId]).then((r) => r[0]);

export const SQL_REVIEW_INSERT = `INSERT INTO review (customer_id, component_id, rating, comment)
VALUES (?, ?, ?, ?)`;
export const SQL_REVIEW_UPDATE = `UPDATE review
SET rating = ?, comment = ?
WHERE customer_id = ? AND component_id = ?`;
export const SQL_REVIEW_DELETE = `DELETE FROM review WHERE customer_id = ? AND component_id = ?`;

// One review per customer per part: update the existing row, otherwise insert.
export function saveReview(customerId: number, componentId: number, rating: number, comment: string | null) {
  return transaction(async (db) => {
    const existing = await db.query(SQL_MY_REVIEW, [customerId, componentId]);
    if (existing.length > 0) await db.query(SQL_REVIEW_UPDATE, [rating, comment, customerId, componentId]);
    else await db.query(SQL_REVIEW_INSERT, [customerId, componentId, rating, comment]);
  });
}
export const deleteReview = (customerId: number, componentId: number) =>
  query(SQL_REVIEW_DELETE, [customerId, componentId]);

/* ---------- Cart ---------- */

export interface CartItem {
  component_id: number;
  name: string;
  price: number;
  stock_qty: number;
  quantity: number;
  subtotal: number;
}

export const SQL_CART_ITEMS = `SELECT co.component_id, co.name, co.price, co.stock_qty, ci.quantity,
       ci.quantity * co.price AS subtotal
FROM cart ca
JOIN cart_item ci ON ci.cart_id = ca.cart_id
JOIN component co ON co.component_id = ci.component_id
WHERE ca.customer_id = ?
ORDER BY co.name`;
export const cartItems = (customerId: number) => query<CartItem>(SQL_CART_ITEMS, [customerId]);

export const SQL_CART_TOTAL = `SELECT COALESCE(SUM(ci.quantity * co.price), 0) AS total
FROM cart ca
JOIN cart_item ci ON ci.cart_id = ca.cart_id
JOIN component co ON co.component_id = ci.component_id
WHERE ca.customer_id = ?`;
export const cartTotal = (customerId: number) =>
  query<{ total: number }>(SQL_CART_TOTAL, [customerId]).then((r) => r[0].total);

// Locks the customer's row until the transaction ends, so two quick clicks run one after the other.
export const SQL_CART_LOCK = `SELECT user_id FROM customer WHERE user_id = ? FOR UPDATE`;
export const SQL_CART_FIND = `SELECT cart_id FROM cart WHERE customer_id = ?`;
export const SQL_CART_INSERT = `INSERT INTO cart (customer_id) VALUES (?)`;
export const SQL_CART_QUANTITY = `SELECT quantity FROM cart_item WHERE cart_id = ? AND component_id = ?`;
export const SQL_CART_STOCK = `SELECT stock_qty FROM component WHERE component_id = ?`;
export const SQL_CART_ADD = `INSERT INTO cart_item (cart_id, component_id, quantity)
VALUES (?, ?, ?)`;
export const SQL_CART_UPDATE = `UPDATE cart_item
SET quantity = ?
WHERE component_id = ? AND cart_id = (SELECT cart_id FROM cart WHERE customer_id = ?)`;
export const SQL_CART_REMOVE = `DELETE FROM cart_item
WHERE component_id = ? AND cart_id = (SELECT cart_id FROM cart WHERE customer_id = ?)`;

/** Adds pieces of a part, on top of any already in the cart. If that is more than the stock, nothing changes. */
export function addToCart(customerId: number, componentId: number, quantity: number) {
  return transaction(async (db) => {
    await db.query(SQL_CART_LOCK, [customerId]);
    const [{ stock_qty }] = await db.query<{ stock_qty: number }>(SQL_CART_STOCK, [componentId]);
    const [cart] = await db.query<{ cart_id: number }>(SQL_CART_FIND, [customerId]);
    const [item] = cart ? await db.query<{ quantity: number }>(SQL_CART_QUANTITY, [cart.cart_id, componentId]) : [];
    const inCart = item?.quantity ?? 0;
    if (inCart + quantity > stock_qty) return { added: false, inCart, stock_qty };

    if (item) {
      await db.query(SQL_CART_UPDATE, [inCart + quantity, componentId, customerId]);
    } else {
      const cartId = cart?.cart_id ?? (await db.insert(SQL_CART_INSERT, [customerId]));
      await db.query(SQL_CART_ADD, [cartId, componentId, quantity]);
    }
    return { added: true, inCart: inCart + quantity, stock_qty };
  });
}

// Everything a tutorial or a project needs, on top of what is already in the cart. A part without enough stock is left out.
// A project can be built more than once, so its quantities are multiplied.
const LISTS = {
  tutorial: { from: 'component_needed', id: 'tutorial_id', quantity: 'li.quantity' },
  project: { from: 'requires', id: 'project_id', quantity: 'li.quantity * ?' },
};
type List = keyof typeof LISTS;
export function sqlCartAllShort(list: List) {
  const { from, id, quantity } = LISTS[list];
  return `SELECT li.component_id
FROM ${from} li
JOIN component co      ON co.component_id = li.component_id
LEFT JOIN cart ca      ON ca.customer_id = ?
LEFT JOIN cart_item ci ON ci.cart_id = ca.cart_id AND ci.component_id = li.component_id
WHERE li.${id} = ? AND COALESCE(ci.quantity, 0) + ${quantity} > co.stock_qty`;
}
export function sqlCartAddAll(list: List) {
  const { from, id, quantity } = LISTS[list];
  return `INSERT INTO cart_item (cart_id, component_id, quantity)
SELECT ca.cart_id, li.component_id, ${quantity}
FROM ${from} li
JOIN component co      ON co.component_id = li.component_id
JOIN cart ca           ON ca.customer_id = ?
LEFT JOIN cart_item ci ON ci.cart_id = ca.cart_id AND ci.component_id = li.component_id
WHERE li.${id} = ? AND COALESCE(ci.quantity, 0) + ${quantity} <= co.stock_qty
ON DUPLICATE KEY UPDATE quantity = cart_item.quantity + VALUES(quantity)`;
}
/** Returns the ids of the parts that were left out. */
function addListToCart(list: List, customerId: number, id: number, times: number[]) {
  return transaction(async (db) => {
    await db.query(SQL_CART_LOCK, [customerId]);
    const [cart] = await db.query<{ cart_id: number }>(SQL_CART_FIND, [customerId]);
    if (!cart) await db.insert(SQL_CART_INSERT, [customerId]);
    const short = await db.query<{ component_id: number }>(sqlCartAllShort(list), [customerId, id, ...times]);
    await db.query(sqlCartAddAll(list), [...times, customerId, id, ...times]);
    return short.map((p) => p.component_id);
  });
}
export const addTutorialToCart = (customerId: number, tutorialId: number) => addListToCart('tutorial', customerId, tutorialId, []);
export const addProjectToCart = (customerId: number, projectId: number, builds: number) => addListToCart('project', customerId, projectId, [builds]);

/** Sets the quantity and returns null, or changes nothing and returns the stock if there isn't enough. */
export function setCartQuantity(customerId: number, componentId: number, quantity: number) {
  return transaction(async (db) => {
    await db.query(SQL_CART_LOCK, [customerId]);
    const [part] = await db.query<{ stock_qty: number }>(SQL_CART_STOCK, [componentId]);
    if (!part || quantity > part.stock_qty) return part?.stock_qty ?? 0;
    await db.query(SQL_CART_UPDATE, [quantity, componentId, customerId]);
    return null;
  });
}
export const removeFromCart = (customerId: number, componentId: number) =>
  query(SQL_CART_REMOVE, [componentId, customerId]);

/* ---------- Vouchers ---------- */

export interface Voucher {
  code: string;
  /** Percent off. */
  discount: number;
  expired: number;
}

// The expiry day itself still counts.
export const SQL_VOUCHER = `SELECT code, discount,
       CASE WHEN expiry < CURRENT_DATE THEN 1 ELSE 0 END AS expired
FROM voucher
WHERE code = ?`;
/** Codes are stored in capitals, so any casing works. */
export const findVoucher = (code: string) =>
  query<Voucher>(SQL_VOUCHER, [code.toUpperCase()]).then((r): Voucher | undefined => r[0]);

export const SQL_CART_DISCOUNT = `SELECT ROUND(SUM(ci.quantity * co.price) * v.discount / 100, 2) AS money_off
FROM voucher v
JOIN cart ca      ON ca.customer_id = ?
JOIN cart_item ci ON ci.cart_id = ca.cart_id
JOIN component co ON co.component_id = ci.component_id
WHERE v.code = ? AND v.expiry >= CURRENT_DATE
GROUP BY v.code, v.discount`;
/** What the voucher takes off the cart: 0 if the cart is empty or the code isn't valid. */
export const cartDiscount = (customerId: number, code: string) =>
  query<{ money_off: number }>(SQL_CART_DISCOUNT, [customerId, code]).then((r) => r[0]?.money_off ?? 0);

/* ---------- Orders ---------- */

export interface OrderLine {
  order_id: number;
  component_id: number;
  name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export type OrderStatus = 'pending' | 'shipped' | 'delivered' | 'cancelled';

export interface Order {
  order_id: number;
  order_date: string;
  status: OrderStatus;
  ship_to: string;
  voucher_code: string | null;
  /** The parts added up, before the voucher. */
  items_total: number;
  money_off: number;
  /** What the customer pays: items_total - money_off + delivery_charge. */
  order_total: number;
  /** The payment; all null if the order was cancelled before one was made. */
  method: Method | null;
  amount: number | null;
  paid_at: string | null;
  /** The shipment; null if the order was cancelled before one was made. */
  tracking_no: string | null;
  courier: string | null;
  delivery_charge: number;
  /** Reward points the order earns when it is delivered. */
  points: number | null;
  /** What went back to the wallet, after cancelling or an approved refund. */
  refunded: number | null;
  /** The refund request, if there is one. */
  refund_status: TicketStatus | null;
  lines: OrderLine[];
}

/** One reward point for each this many taka paid for parts (after the voucher, without delivery). */
export const TAKA_PER_POINT = 100;
const POINTS_SQL = `FLOOR((tx.amount - s.delivery_charge) / ${TAKA_PER_POINT})`;

// Orders with their totals, payment and shipment. "where" picks the orders.
// No expiry check on the voucher: an order keeps its discount after it runs out.
const ordersSql = (where: string, sort: string, staff = false) => `SELECT t.order_id, t.order_date, t.status, t.ship_to, t.voucher_code,
       t.items_total, t.money_off, COALESCE(s.delivery_charge, 0) AS delivery_charge,
       t.items_total - t.money_off + COALESCE(s.delivery_charge, 0) AS order_total,
       tx.method, tx.amount, tx.paid_at, s.tracking_no, s.courier,
       ${POINTS_SQL} AS points, w.amount AS refunded, k.status AS refund_status${staff ? `,
       u.first_name, u.last_name,
       (SELECT GROUP_CONCAT(up.phone ORDER BY up.phone) FROM user_phone up WHERE up.user_id = t.customer_id) AS phones` : ''}
FROM (
  SELECT o.order_id, o.order_date, o.status, o.ship_to, o.customer_id, o.voucher_code,
         SUM(oi.quantity * oi.unit_price) AS items_total,
         ROUND(SUM(oi.quantity * oi.unit_price) * COALESCE(v.discount, 0) / 100, 2) AS money_off
  FROM orders o
  JOIN order_item oi  ON oi.order_id = o.order_id
  LEFT JOIN voucher v ON v.code = o.voucher_code
  WHERE ${where}
  GROUP BY o.order_id, o.order_date, o.status, o.ship_to, o.customer_id, o.voucher_code, v.discount
) t
LEFT JOIN transaction tx ON tx.order_id = t.order_id
LEFT JOIN shipment s     ON s.order_id = t.order_id
LEFT JOIN wallet_entry w ON w.order_id = t.order_id AND w.source = 'refund'
LEFT JOIN ticket k       ON k.order_id = t.order_id${staff ? '\nJOIN users u ON u.user_id = t.customer_id' : ''}
ORDER BY ${sort}`;
const orderLinesSql = (where: string) => `SELECT oi.order_id, oi.component_id, co.name, oi.quantity, oi.unit_price,
       oi.quantity * oi.unit_price AS subtotal
FROM orders o
JOIN order_item oi ON oi.order_id = o.order_id
JOIN component co  ON co.component_id = oi.component_id
WHERE ${where}
ORDER BY co.name`;
const withLines = <T extends { order_id: number }>(orders: T[], lines: OrderLine[]) =>
  orders.map((o) => ({ ...o, lines: lines.filter((l) => l.order_id === o.order_id) }));

export const SQL_ORDERS = ordersSql('o.customer_id = ?', 't.order_date DESC, t.order_id DESC');
export const SQL_ORDER_LINES = orderLinesSql('o.customer_id = ?');

/** A customer's orders, newest first, each with its lines. */
export async function customerOrders(customerId: number): Promise<Order[]> {
  const [orders, lines] = await Promise.all([
    query<Omit<Order, 'lines'>>(SQL_ORDERS, [customerId]),
    query<OrderLine>(SQL_ORDER_LINES, [customerId]),
  ]);
  return withLines(orders, lines);
}

/* ---------- Shipments ---------- */

/** What the customer can pick at checkout, and what each costs in taka. */
export const COURIERS: Record<string, { name: string; charge: number }> = {
  steadfast: { name: 'Steadfast', charge: 60 },
  redx: { name: 'RedX', charge: 70 },
  pathao: { name: 'Pathao', charge: 80 },
};
export const courierName = (key: string) => (Object.hasOwn(COURIERS, key) ? COURIERS[key].name : key);

export const SQL_SHIPMENT_INSERT = `INSERT INTO shipment (tracking_no, courier, delivery_charge, order_id)
VALUES (?, ?, ?, ?)`;
const newTrackingNo = () => 'E77-' + randomBytes(5).toString('hex').toUpperCase();

export interface Tracked {
  tracking_no: string;
  courier: string;
  order_date: string;
  status: OrderStatus;
}
// Anyone with the number can look, so no name, address or parts.
export const SQL_TRACK = `SELECT s.tracking_no, s.courier, o.order_date, o.status
FROM shipment s
JOIN orders o ON o.order_id = s.order_id
WHERE s.tracking_no = ?`;
export const track = (trackingNo: string) =>
  query<Tracked>(SQL_TRACK, [trackingNo]).then((r): Tracked | undefined => r[0]);

export type StaffOrder = Order & { first_name: string; last_name: string | null; /** The customer's numbers, with commas between. */ phones: string | null };
const OPEN = "o.status IN ('pending', 'shipped')";
const FINISHED = "o.status IN ('delivered', 'cancelled')";
/** Orders still to send or deliver, oldest first, or the finished ones, newest first. */
export const sqlStaffOrders = (finished: boolean) =>
  ordersSql(finished ? FINISHED : OPEN, finished ? 't.order_date DESC, t.order_id DESC' : 't.order_date, t.order_id', true);
export const sqlStaffOrderLines = (finished: boolean) => orderLinesSql(finished ? FINISHED : OPEN);
export async function staffOrders(finished: boolean): Promise<StaffOrder[]> {
  const [orders, lines] = await Promise.all([
    query<Omit<StaffOrder, 'lines'>>(sqlStaffOrders(finished)),
    query<OrderLine>(sqlStaffOrderLines(finished)),
  ]);
  return withLines(orders, lines);
}

export const SQL_ORDER_LOCK = `SELECT status, customer_id FROM orders WHERE order_id = ? FOR UPDATE`;
export const SQL_ORDER_STATUS = `UPDATE orders SET status = ? WHERE order_id = ?`;
// Only cash is still unpaid on delivery; other payments keep their date.
export const SQL_TXN_COLLECT = `UPDATE transaction
SET paid_at = CURRENT_TIMESTAMP
WHERE order_id = ? AND paid_at IS NULL`;

export const SQL_ORDER_POINTS = `SELECT ${POINTS_SQL} AS points
FROM transaction tx
JOIN shipment s ON s.order_id = tx.order_id
WHERE tx.order_id = ?`;
export const SQL_POINTS_ADD = `UPDATE customer SET reward_points = reward_points + ? WHERE user_id = ?`;

/** pending to shipped, or shipped to delivered (which also marks cash as paid and gives the reward points). False if the order wasn't at the step before. */
export function advanceOrder(orderId: number, to: 'shipped' | 'delivered') {
  return transaction(async (db) => {
    const [order] = await db.query<{ status: OrderStatus; customer_id: number }>(SQL_ORDER_LOCK, [orderId]);
    if (order?.status !== (to === 'shipped' ? 'pending' : 'shipped')) return false;
    await db.query(SQL_ORDER_STATUS, [to, orderId]);
    if (to === 'delivered') {
      await db.query(SQL_CART_LOCK, [order.customer_id]);
      await db.query(SQL_TXN_COLLECT, [orderId]);
      const [earned] = await db.query<{ points: number }>(SQL_ORDER_POINTS, [orderId]);
      if (earned) await db.query(SQL_POINTS_ADD, [earned.points, order.customer_id]);
    }
    return true;
  });
}

/* ---------- Wallet and reward points ---------- */

/** Ways to add money. Simulated, like every payment here. */
export const TOP_UPS = { bkash: 'bKash', nagad: 'Nagad', card: 'Card' };
/** The least and most taka that can be added at once. */
export const TOP_UP_MIN = 10;
export const TOP_UP_MAX = 50000;
/** What one point becomes in the wallet, in taka. */
export const TAKA_FOR_POINT = 1;

export interface WalletEntry {
  entry_id: number;
  /** Money in is positive, money out is negative. */
  amount: number;
  source: keyof typeof TOP_UPS | 'points' | 'order' | 'refund';
  created_at: string;
  order_id: number | null;
}

export const SQL_WALLET_BALANCE = `SELECT COALESCE(SUM(amount), 0) AS balance FROM wallet_entry WHERE customer_id = ?`;
export const walletBalance = (customerId: number) =>
  query<{ balance: number }>(SQL_WALLET_BALANCE, [customerId]).then((r) => r[0].balance);
export const SQL_POINTS = `SELECT reward_points FROM customer WHERE user_id = ?`;
export const rewardPoints = (customerId: number) =>
  query<{ reward_points: number }>(SQL_POINTS, [customerId]).then((r) => r[0]?.reward_points ?? 0);
export const SQL_WALLET_ENTRIES = `SELECT entry_id, amount, source, created_at, order_id
FROM wallet_entry
WHERE customer_id = ?
ORDER BY entry_id DESC`;
export const walletEntries = (customerId: number) => query<WalletEntry>(SQL_WALLET_ENTRIES, [customerId]);

export const SQL_WALLET_ADD = `INSERT INTO wallet_entry (customer_id, amount, source)
VALUES (?, ?, ?)`;
export const topUp = (customerId: number, amount: number, source: keyof typeof TOP_UPS) =>
  query(SQL_WALLET_ADD, [customerId, amount, source]);

export const SQL_POINTS_LOCK = `SELECT reward_points FROM customer WHERE user_id = ? FOR UPDATE`;
export const SQL_POINTS_TAKE = `UPDATE customer SET reward_points = reward_points - ? WHERE user_id = ?`;
/** Turns points into wallet money. False if the customer doesn't have that many. */
export function convertPoints(customerId: number, points: number) {
  return transaction(async (db) => {
    const [customer] = await db.query<{ reward_points: number }>(SQL_POINTS_LOCK, [customerId]);
    if (!customer || customer.reward_points < points) return false;
    await db.query(SQL_POINTS_TAKE, [points, customerId]);
    await db.query(SQL_WALLET_ADD, [customerId, points * TAKA_FOR_POINT, 'points']);
    return true;
  });
}

/* ---------- Checkout ---------- */

export const METHODS = { ...TOP_UPS, wallet: 'Wallet', cash: 'Cash on delivery' };
export type Method = keyof typeof METHODS;

export interface Address {
  street: string | null;
  area: string | null;
  district: string | null;
}

export const SQL_ADDRESS = `SELECT street, area, district FROM customer WHERE user_id = ?`;
export const customerAddress = (customerId: number) =>
  query<Address>(SQL_ADDRESS, [customerId]).then((r) => r[0]);
// Only a customer who has no address yet: a one-time address doesn't replace the one they have.
export const SQL_ADDRESS_FILL = `UPDATE customer
SET street = ?, area = ?, district = ?
WHERE user_id = ? AND street IS NULL AND area IS NULL AND district IS NULL`;

// Locks the parts too, so nobody else can buy or reprice them until this order is saved.
// Always in the same order, so two checkouts can't each wait for the other.
export const SQL_CHECKOUT_LINES = `SELECT co.component_id, co.name, co.price, co.stock_qty, ci.quantity
FROM cart ca
JOIN cart_item ci ON ci.cart_id = ca.cart_id
JOIN component co ON co.component_id = ci.component_id
WHERE ca.customer_id = ?
ORDER BY co.component_id
FOR UPDATE`;
export const SQL_ORDER_INSERT = `INSERT INTO orders (ship_to, customer_id, voucher_code)
VALUES (?, ?, ?)`;
export const SQL_ORDER_ITEMS_INSERT = `INSERT INTO order_item (order_id, component_id, quantity, unit_price)
SELECT o.order_id, ci.component_id, ci.quantity, co.price
FROM orders o
JOIN cart ca      ON ca.customer_id = o.customer_id
JOIN cart_item ci ON ci.cart_id = ca.cart_id
JOIN component co ON co.component_id = ci.component_id
WHERE o.order_id = ?`;
export const SQL_TXN_PAID = `INSERT INTO transaction (method, amount, order_id, paid_at)
VALUES (?, ?, ?, CURRENT_TIMESTAMP)`;
export const SQL_TXN_CASH = `INSERT INTO transaction (method, amount, order_id)
VALUES (?, ?, ?)`;
export const SQL_WALLET_PAY = `INSERT INTO wallet_entry (customer_id, amount, source, order_id)
VALUES (?, ?, 'order', ?)`;
export const SQL_STOCK_TAKE = `UPDATE component
SET stock_qty = stock_qty - (SELECT oi.quantity FROM order_item oi
                             WHERE oi.order_id = ? AND oi.component_id = component.component_id)
WHERE component_id IN (SELECT component_id FROM order_item WHERE order_id = ?)`;
export const SQL_CART_EMPTY = `DELETE FROM cart_item
WHERE cart_id = (SELECT cart_id FROM cart WHERE customer_id = ?)`;

const paisa = (n: number) => Math.round(n * 100);

export interface Checkout {
  address: { street: string; area: string; district: string };
  method: Method;
  /** A key of COURIERS; the charge is looked up there, never taken from the form. */
  courier: string;
  voucherCode: string | null;
  /** The total the customer saw and agreed to. */
  expected: number;
}
export type CheckoutResult =
  | { ok: true; orderId: number }
  | { ok: false; reason: 'empty' | 'voucher' | 'total' | 'wallet' }
  | { ok: false; reason: 'stock'; short: { name: string; stock_qty: number }[] };

/**
 * Turns the cart into a paid order: ORDER, ORDER_ITEM, TRANSACTION and SHIPMENT are saved, the stock goes down and
 * the cart is emptied, all together or not at all. Every refusal comes before the first change.
 */
export function placeOrder(customerId: number, { address, method, courier, voucherCode, expected }: Checkout): Promise<CheckoutResult> {
  return transaction(async (db): Promise<CheckoutResult> => {
    // Both locks come first. A second click waits here, then finds the cart empty.
    await db.query(SQL_CART_LOCK, [customerId]);
    const lines = await db.query<{ name: string; stock_qty: number; quantity: number }>(SQL_CHECKOUT_LINES, [customerId]);
    if (lines.length === 0) return { ok: false, reason: 'empty' };
    const short = lines.filter((l) => l.quantity > l.stock_qty);
    if (short.length > 0) return { ok: false, reason: 'stock', short };

    const [voucher] = voucherCode ? await db.query<Voucher>(SQL_VOUCHER, [voucherCode]) : [];
    if (voucherCode && (!voucher || voucher.expired)) return { ok: false, reason: 'voucher' };

    const [{ total }] = await db.query<{ total: number }>(SQL_CART_TOTAL, [customerId]);
    const [discount] = voucher ? await db.query<{ money_off: number }>(SQL_CART_DISCOUNT, [customerId, voucher.code]) : [];
    const { charge } = COURIERS[courier];
    const amount = (paisa(total) - paisa(discount?.money_off ?? 0) + paisa(charge)) / 100;
    if (paisa(amount) !== paisa(expected)) return { ok: false, reason: 'total' };
    if (method === 'wallet') {
      // The customer is locked, so no other order can spend this money meanwhile.
      const [{ balance }] = await db.query<{ balance: number }>(SQL_WALLET_BALANCE, [customerId]);
      if (paisa(balance) < paisa(amount)) return { ok: false, reason: 'wallet' };
    }

    const { street, area, district } = address;
    const orderId = await db.insert(SQL_ORDER_INSERT, [`${street}, ${area}, ${district}`, customerId, voucher?.code ?? null]);
    await db.query(SQL_ORDER_ITEMS_INSERT, [orderId]);
    await db.query(method === 'cash' ? SQL_TXN_CASH : SQL_TXN_PAID, [method, amount, orderId]);
    if (method === 'wallet') await db.query(SQL_WALLET_PAY, [customerId, -amount, orderId]);
    await db.query(SQL_SHIPMENT_INSERT, [newTrackingNo(), courier, charge, orderId]);
    await db.query(SQL_STOCK_TAKE, [orderId, orderId]);
    await db.query(SQL_CART_EMPTY, [customerId]);
    await db.query(SQL_ADDRESS_FILL, [street, area, district, customerId]);
    return { ok: true, orderId };
  });
}

/* ---------- Cancelling, refunds and support tickets ---------- */

// Locked in the same order as at checkout, so the two can't each wait for the other.
export const SQL_ORDER_PARTS_LOCK = `SELECT co.component_id
FROM order_item oi
JOIN component co ON co.component_id = oi.component_id
WHERE oi.order_id = ?
ORDER BY co.component_id
FOR UPDATE`;
export const SQL_STOCK_RETURN = `UPDATE component
SET stock_qty = stock_qty + (SELECT oi.quantity FROM order_item oi
                             WHERE oi.order_id = ? AND oi.component_id = component.component_id)
WHERE component_id IN (SELECT component_id FROM order_item WHERE order_id = ?)`;
export const SQL_ORDER_PAYMENT = `SELECT tx.amount, tx.paid_at, tx.amount - s.delivery_charge AS parts_paid, ${POINTS_SQL} AS points
FROM transaction tx
JOIN shipment s ON s.order_id = tx.order_id
WHERE tx.order_id = ?`;
interface OrderPayment { amount: number; paid_at: string | null; parts_paid: number; points: number }
export const SQL_WALLET_REFUND = `INSERT INTO wallet_entry (customer_id, amount, source, order_id)
VALUES (?, ?, 'refund', ?)`;

/**
 * The customer cancels an order that hasn't been sent: the parts go back on the shelf and whatever was paid,
 * delivery included, goes to the wallet. False if it isn't their order or it is no longer pending.
 */
export function cancelOrder(customerId: number, orderId: number) {
  return transaction(async (db) => {
    const [order] = await db.query<{ status: OrderStatus; customer_id: number }>(SQL_ORDER_LOCK, [orderId]);
    if (order?.customer_id !== customerId || order.status !== 'pending') return false;
    await db.query(SQL_CART_LOCK, [customerId]);
    await db.query(SQL_ORDER_PARTS_LOCK, [orderId]);
    await db.query(SQL_ORDER_STATUS, ['cancelled', orderId]);
    await db.query(SQL_STOCK_RETURN, [orderId, orderId]);
    const [payment] = await db.query<OrderPayment>(SQL_ORDER_PAYMENT, [orderId]);
    if (payment?.paid_at && payment.amount > 0) await db.query(SQL_WALLET_REFUND, [customerId, payment.amount, orderId]);
    return true;
  });
}

export type TicketStatus = 'open' | 'approved' | 'rejected' | 'answered';
export interface Ticket {
  ticket_id: number;
  kind: 'refund' | 'help';
  message: string;
  status: TicketStatus;
  created_at: string;
  order_id: number | null;
  reply: string | null;
  closed_at: string | null;
  /** What an approved refund put in the wallet. */
  refunded: number | null;
}
export type StaffTicket = Ticket & {
  customer_id: number;
  first_name: string;
  last_name: string | null;
  email: string;
  /** What the customer paid for the parts, without delivery. */
  parts_paid: number | null;
};

const TICKET_COLUMNS = `k.ticket_id, k.kind, k.message, k.status, k.created_at, k.order_id, k.reply, k.closed_at, w.amount AS refunded`;
export const SQL_TICKETS = `SELECT ${TICKET_COLUMNS}
FROM ticket k
LEFT JOIN wallet_entry w ON w.order_id = k.order_id AND w.source = 'refund'
WHERE k.customer_id = ?
ORDER BY k.ticket_id DESC`;
export const customerTickets = (customerId: number) => query<Ticket>(SQL_TICKETS, [customerId]);
/** Open tickets, oldest first, or the closed ones, newest first. */
export const sqlStaffTickets = (closed: boolean) => `SELECT ${TICKET_COLUMNS},
       k.customer_id, u.first_name, u.last_name, u.email, tx.amount - s.delivery_charge AS parts_paid
FROM ticket k
JOIN users u             ON u.user_id = k.customer_id
LEFT JOIN transaction tx ON tx.order_id = k.order_id
LEFT JOIN shipment s     ON s.order_id = k.order_id
LEFT JOIN wallet_entry w ON w.order_id = k.order_id AND w.source = 'refund'
WHERE k.status ${closed ? '<>' : '='} 'open'
ORDER BY ${closed ? 'k.closed_at DESC, k.ticket_id DESC' : 'k.ticket_id'}`;
export const staffTickets = (closed: boolean) => query<StaffTicket>(sqlStaffTickets(closed));

export const SQL_TICKET_HELP = `INSERT INTO ticket (kind, message, customer_id)
VALUES ('help', ?, ?)`;
export const askHelp = (customerId: number, message: string) => query(SQL_TICKET_HELP, [message, customerId]);

export const SQL_TICKET_OF_ORDER = `SELECT ticket_id FROM ticket WHERE order_id = ?`;
export const SQL_TICKET_REFUND = `INSERT INTO ticket (kind, message, customer_id, order_id)
VALUES ('refund', ?, ?, ?)`;
/** Asks for a refund, once per delivered order. False if it isn't their order, wasn't delivered or was asked before. */
export function askRefund(customerId: number, orderId: number, message: string) {
  return transaction(async (db) => {
    const [order] = await db.query<{ status: OrderStatus; customer_id: number }>(SQL_ORDER_LOCK, [orderId]);
    if (order?.customer_id !== customerId || order.status !== 'delivered') return false;
    if ((await db.query(SQL_TICKET_OF_ORDER, [orderId])).length > 0) return false;
    await db.query(SQL_TICKET_REFUND, [message, customerId, orderId]);
    return true;
  });
}

export const SQL_TICKET_LOCK = `SELECT kind, status, customer_id, order_id FROM ticket WHERE ticket_id = ? FOR UPDATE`;
export const SQL_TICKET_CLOSE = `UPDATE ticket
SET status = ?, reply = ?, staff_id = ?, closed_at = CURRENT_TIMESTAMP
WHERE ticket_id = ?`;
export interface Decision {
  status: Exclude<TicketStatus, 'open'>;
  reply: string | null;
  /** Approved refunds only: the parts came back fit to sell. */
  restock: boolean;
}
/**
 * Staff answer a help ticket, or approve or reject a refund. An approved refund puts what was paid for the parts
 * (not delivery) in the wallet and takes back the points the order earned. Points already turned into money
 * come off the refund instead. Says 'own' for the staff member's own ticket, 'closed' if there is nothing to decide.
 */
export function closeTicket(ticketId: number, staffId: number, { status, reply, restock }: Decision): Promise<'ok' | 'own' | 'closed'> {
  return transaction(async (db) => {
    const [ticket] = await db.query<{ kind: Ticket['kind']; status: TicketStatus; customer_id: number; order_id: number }>(SQL_TICKET_LOCK, [ticketId]);
    if (ticket?.status !== 'open' || (ticket.kind === 'help') !== (status === 'answered')) return 'closed';
    if (ticket.customer_id === staffId) return 'own';
    if (status === 'approved') {
      const { customer_id, order_id } = ticket;
      const [customer] = await db.query<{ reward_points: number }>(SQL_POINTS_LOCK, [customer_id]);
      if (restock) await db.query(SQL_ORDER_PARTS_LOCK, [order_id]);
      const [payment] = await db.query<OrderPayment>(SQL_ORDER_PAYMENT, [order_id]);
      const taken = Math.min(payment.points, customer.reward_points);
      const refund = (paisa(payment.parts_paid) - paisa((payment.points - taken) * TAKA_FOR_POINT)) / 100;
      if (taken > 0) await db.query(SQL_POINTS_TAKE, [taken, customer_id]);
      if (refund > 0) await db.query(SQL_WALLET_REFUND, [customer_id, refund, order_id]);
      if (restock) await db.query(SQL_STOCK_RETURN, [order_id, order_id]);
    }
    await db.query(SQL_TICKET_CLOSE, [status, reply, staffId, ticketId]);
    return 'ok';
  });
}

/* ---------- Staff: inventory and part editing ---------- */

export interface ComponentInput {
  name: string;
  price: number;
  description: string | null;
  package: string | null;
  datasheet: string | null;
  category_id: number;
  alternative_of: number | null;
}

export interface CategoryOption {
  category_id: number;
  name: string;
  parent_name: string | null;
}

export const SQL_CATEGORY_OPTIONS = `SELECT c.category_id, c.name, p.name AS parent_name
FROM category c
LEFT JOIN category p ON p.category_id = c.parent_id
ORDER BY c.category_id`;
export const categoryOptions = () => query<CategoryOption>(SQL_CATEGORY_OPTIONS);

export const SQL_COMPONENT_OPTIONS = `SELECT component_id, name FROM component ORDER BY name`;
export const componentOptions = () => query<{ component_id: number; name: string }>(SQL_COMPONENT_OPTIONS);

// Every part, emptiest shelf first. lowOnly keeps the ones under 10.
export function sqlInventory(lowOnly: boolean) {
  return `${PART_SELECT}${lowOnly ? '\nWHERE co.stock_qty < 10' : ''}\nORDER BY co.stock_qty, co.name`;
}
export const inventory = (lowOnly: boolean) => query<PartRow>(sqlInventory(lowOnly));

export interface RestockRow {
  component_id: number;
  component_name: string;
  supplier_id: number;
  supplier_name: string;
  restock_date: string;
  quantity: number;
  staff_first: string;
  staff_last: string | null;
}

const RESTOCK_SELECT = `SELECT rs.component_id, co.name AS component_name, rs.supplier_id, sp.name AS supplier_name,
       rs.restock_date, rs.quantity, u.first_name AS staff_first, u.last_name AS staff_last
FROM restock rs
JOIN component co ON co.component_id = rs.component_id
JOIN supplier sp  ON sp.supplier_id  = rs.supplier_id
JOIN users u      ON u.user_id       = rs.staff_id`;

export const SQL_RECENT_RESTOCKS = `${RESTOCK_SELECT}\nORDER BY rs.restock_date DESC\nLIMIT 10`;
export const SQL_PART_RESTOCKS = `${RESTOCK_SELECT}\nWHERE rs.component_id = ?\nORDER BY rs.restock_date DESC`;
export const SQL_SUPPLIER_RESTOCKS = `${RESTOCK_SELECT}\nWHERE rs.supplier_id = ?\nORDER BY rs.restock_date DESC`;
export const recentRestocks = () => query<RestockRow>(SQL_RECENT_RESTOCKS);
export const partRestocks = (id: number) => query<RestockRow>(SQL_PART_RESTOCKS, [id]);
export const supplierRestocks = (id: number) => query<RestockRow>(SQL_SUPPLIER_RESTOCKS, [id]);

// Only suppliers that can supply the part are offered when logging a restock.
export const SQL_SUPPLIERS_OF_PART = `SELECT sp.supplier_id, sp.name
FROM supplier_component sc
JOIN supplier sp ON sp.supplier_id = sc.supplier_id
WHERE sc.available_component = ?
ORDER BY sp.name`;
export const suppliersOfPart = (id: number) =>
  query<{ supplier_id: number; name: string }>(SQL_SUPPLIERS_OF_PART, [id]);

export const SQL_COMPONENT_UPDATE = `UPDATE component
SET name = ?, price = ?, description = ?, package = ?, datasheet = ?, category_id = ?, alternative_of = ?
WHERE component_id = ?`;
// A changed price is logged by trigger trg_component_price_log; nothing extra to do here.
export const updateComponent = (id: number, c: ComponentInput) =>
  query(SQL_COMPONENT_UPDATE, [c.name, c.price, c.description, c.package, c.datasheet, c.category_id, c.alternative_of, id]);

export const SQL_COMPONENT_INSERT = `INSERT INTO component (name, price, stock_qty, description, package, datasheet, category_id, alternative_of)
VALUES (?, ?, 0, ?, ?, ?, ?, ?)`;
export const sqlSubtypeInsert = (kind: Kind) => {
  const { table, fields } = SUBTYPES[kind];
  return `INSERT INTO ${table} (component_id, ${fields.map((f) => f.name).join(', ')})\nVALUES (?${', ?'.repeat(fields.length)})`;
};

// A new part and its one subtype row go in together (disjoint, total specialization).
export function createComponent(c: ComponentInput, kind: Kind, sub: Record<string, string | number>) {
  return transaction(async (db) => {
    const id = await db.insert(
      SQL_COMPONENT_INSERT,
      [c.name, c.price, c.description, c.package, c.datasheet, c.category_id, c.alternative_of],
    );
    await db.query(sqlSubtypeInsert(kind), [id, ...SUBTYPES[kind].fields.map((f) => sub[f.name])]);
    return id;
  });
}

export const SQL_RESTOCK_INSERT = `INSERT INTO restock (component_id, supplier_id, restock_date, staff_id, quantity)
VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?)`;
export const SQL_STOCK_ADD = `UPDATE component
SET stock_qty = stock_qty + ?
WHERE component_id = ?`;

// The delivery is logged and the shelf count goes up together, or neither happens.
export function recordRestock(componentId: number, supplierId: number, staffId: number, quantity: number) {
  return transaction(async (db) => {
    await db.query(SQL_RESTOCK_INSERT, [componentId, supplierId, staffId, quantity]);
    await db.query(SQL_STOCK_ADD, [quantity, componentId]);
  });
}

/* ---------- Staff: suppliers ---------- */

export interface Supplier {
  supplier_id: number;
  name: string;
  phone: string;
  component_count: number;
}

export const SQL_SUPPLIERS = `SELECT sp.supplier_id, sp.name, sp.phone,
       (SELECT COUNT(*) FROM supplier_component sc WHERE sc.supplier_id = sp.supplier_id) AS component_count
FROM supplier sp
ORDER BY sp.name`;
export const suppliers = () => query<Supplier>(SQL_SUPPLIERS);

export const SQL_ALL_BRANDS = `SELECT supplier_id, brand FROM supplier_brand ORDER BY brand`;
export const allBrands = () => query<{ supplier_id: number; brand: string }>(SQL_ALL_BRANDS);

export const SQL_SUPPLIER = `SELECT sp.supplier_id, sp.name, sp.phone,
       (SELECT COUNT(*) FROM supplier_component sc WHERE sc.supplier_id = sp.supplier_id) AS component_count
FROM supplier sp
WHERE sp.supplier_id = ?`;
export const supplier = (id: number) => query<Supplier>(SQL_SUPPLIER, [id]).then((r) => r[0]);

export const SQL_SUPPLIER_BRANDS = `SELECT brand FROM supplier_brand WHERE supplier_id = ? ORDER BY brand`;
export const supplierBrands = (id: number) =>
  query<{ brand: string }>(SQL_SUPPLIER_BRANDS, [id]).then((rows) => rows.map((r) => r.brand));

export const SQL_SUPPLIED_PARTS = `${PART_SELECT}
JOIN supplier_component sc ON sc.available_component = co.component_id
WHERE sc.supplier_id = ?
ORDER BY co.name`;
export const suppliedParts = (id: number) => query<PartRow>(SQL_SUPPLIED_PARTS, [id]);

export const SQL_UNSUPPLIED_PARTS = `SELECT co.component_id, co.name
FROM component co
WHERE co.component_id NOT IN (
  SELECT available_component FROM supplier_component WHERE supplier_id = ?
)
ORDER BY co.name`;
export const unsuppliedParts = (id: number) =>
  query<{ component_id: number; name: string }>(SQL_UNSUPPLIED_PARTS, [id]);

export const SQL_SUPPLIER_INSERT = `INSERT INTO supplier (name, phone) VALUES (?, ?)`;
export const SQL_SUPPLIER_UPDATE = `UPDATE supplier SET name = ?, phone = ? WHERE supplier_id = ?`;
export const SQL_BRAND_INSERT = `INSERT INTO supplier_brand (supplier_id, brand) VALUES (?, ?)`;
export const SQL_BRANDS_CLEAR = `DELETE FROM supplier_brand WHERE supplier_id = ?`;
export const SQL_SUPPLIES_INSERT = `INSERT INTO supplier_component (supplier_id, available_component) VALUES (?, ?)`;
export const SQL_SUPPLIES_DELETE = `DELETE FROM supplier_component WHERE supplier_id = ? AND available_component = ?`;

export function createSupplier(name: string, phone: string, brands: string[]) {
  return transaction(async (db) => {
    const id = await db.insert(SQL_SUPPLIER_INSERT, [name, phone]);
    for (const b of brands) await db.query(SQL_BRAND_INSERT, [id, b]);
    return id;
  });
}

// The brand list is replaced as a whole: clear it, then insert the new one.
export function updateSupplier(id: number, name: string, phone: string, brands: string[]) {
  return transaction(async (db) => {
    await db.query(SQL_SUPPLIER_UPDATE, [name, phone, id]);
    await db.query(SQL_BRANDS_CLEAR, [id]);
    for (const b of brands) await db.query(SQL_BRAND_INSERT, [id, b]);
  });
}

export const supplyPart = (supplierId: number, componentId: number) =>
  query(SQL_SUPPLIES_INSERT, [supplierId, componentId]);
export const stopSupplyingPart = (supplierId: number, componentId: number) =>
  query(SQL_SUPPLIES_DELETE, [supplierId, componentId]);

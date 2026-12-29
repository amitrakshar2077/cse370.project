// Every SQL statement the site runs lives here. Each page shows the statements it used,
// so the SQL can be read next to the result it produced.
// The statements run unchanged on MariaDB/MySQL and on PostgreSQL (see db.ts), so they
// avoid dialect-only syntax such as <=>, GROUP_CONCAT and backtick-quoted names.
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
  /** Different parts in their cart, for the header: five of one part count once. */
  cart_count: number;
}

interface ActorRow extends Omit<Actor, 'is_staff' | 'is_customer'> {
  staff_rows: number;
  customer_rows: number;
}

export const SQL_ACTOR = `SELECT u.user_id, u.first_name, u.last_name, u.email,
       (SELECT COUNT(*) FROM staff s    WHERE s.user_id = u.user_id) AS staff_rows,
       (SELECT COUNT(*) FROM customer c WHERE c.user_id = u.user_id) AS customer_rows,
       (SELECT COUNT(*)
          FROM cart ca JOIN cart_item ci ON ci.cart_id = ca.cart_id
         WHERE ca.customer_id = u.user_id) AS cart_count
FROM user_session se
JOIN users u ON u.user_id = se.user_id
WHERE se.token_hash = ? AND se.expires_at > CURRENT_TIMESTAMP`;

const toActor = ({ staff_rows, customer_rows, ...u }: ActorRow): Actor => ({
  ...u,
  is_staff: staff_rows > 0,
  is_customer: customer_rows > 0,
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
      const id = await db.insert(SQL_USER_INSERT, [u.first_name, u.last_name, u.username, u.email, u.password_hash], 'user_id');
      await db.query(SQL_CUSTOMER_INSERT, [id]);
      return id;
    });
  } catch (err) {
    // A unique key said no (MySQL's error code, then PostgreSQL's); the message names the key.
    const { code, message } = err as { code?: string; message: string };
    if (code === 'ER_DUP_ENTRY' || code === '23505') return message.includes('uq_users_username') ? 'username' : 'email';
    throw err;
  }
}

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
// (Two statements instead of MySQL's ON DUPLICATE KEY, so it also runs on PostgreSQL.)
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
      const cartId = cart?.cart_id ?? (await db.insert(SQL_CART_INSERT, [customerId], 'cart_id'));
      await db.query(SQL_CART_ADD, [cartId, componentId, quantity]);
    }
    return { added: true, inCart: inCart + quantity, stock_qty };
  });
}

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

/* ---------- Orders ---------- */

export interface OrderLine {
  order_id: number;
  component_id: number;
  name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface Order {
  order_id: number;
  order_date: string;
  status: 'pending' | 'shipped' | 'delivered' | 'cancelled';
  ship_to: string;
  /** Before any voucher: nothing gives an order a voucher yet. */
  order_total: number;
  lines: OrderLine[];
}

export const SQL_ORDERS = `SELECT o.order_id, o.order_date, o.status, o.ship_to,
       SUM(oi.quantity * oi.unit_price) AS order_total
FROM orders o
JOIN order_item oi ON oi.order_id = o.order_id
WHERE o.customer_id = ?
GROUP BY o.order_id, o.order_date, o.status, o.ship_to
ORDER BY o.order_date DESC, o.order_id DESC`;
export const SQL_ORDER_LINES = `SELECT oi.order_id, oi.component_id, co.name, oi.quantity, oi.unit_price,
       oi.quantity * oi.unit_price AS subtotal
FROM orders o
JOIN order_item oi ON oi.order_id = o.order_id
JOIN component co  ON co.component_id = oi.component_id
WHERE o.customer_id = ?
ORDER BY co.name`;

/** A customer's orders, newest first, each with its lines. */
export async function customerOrders(customerId: number): Promise<Order[]> {
  const [orders, lines] = await Promise.all([
    query<Omit<Order, 'lines'>>(SQL_ORDERS, [customerId]),
    query<OrderLine>(SQL_ORDER_LINES, [customerId]),
  ]);
  return orders.map((o) => ({ ...o, lines: lines.filter((l) => l.order_id === o.order_id) }));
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
      'component_id',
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
    const id = await db.insert(SQL_SUPPLIER_INSERT, [name, phone], 'supplier_id');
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

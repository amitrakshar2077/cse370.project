// Every table on the "Relational Schema (8A)" page of the diagram, by area.
// "*" marks a primary key column and "> TABLE" a foreign key.
// Whether a table is built is read from db.init/schema.tables.*.sql, so nothing here needs updating for that.
import { root } from '../../pages.codeview/source-files';

const diagram = {
  'Catalogue': `
    CATEGORY: category_id*, name, parent_id > CATEGORY
    COMPONENT: component_id*, name, price, stock_qty, description, package, datasheet, category_id > CATEGORY, alternative_of > COMPONENT
    COMPONENT_IMAGE: component_id* > COMPONENT, image*
    PIN: component_id* > COMPONENT, pin_no*, label, function
    PRICE_HISTORY: component_id* > COMPONENT, changed_at*, old_price, new_price
    RESISTOR: component_id* > COMPONENT, resistance, tolerance
    CAPACITOR: component_id* > COMPONENT, capacitance, voltage
    IC: component_id* > COMPONENT, pin_count, ic_family
    MICROCONTROLLER: component_id* > COMPONENT, architecture, clock_mhz
    SENSOR: component_id* > COMPONENT, sensor_type, op_voltage
    MODULE: component_id* > COMPONENT, interface, input_voltage`,
  'Users and roles': `
    USER: user_id*, first_name, last_name, email, password, joined_at
    USER_PHONE: user_id* > USER, phone*
    CUSTOMER: user_id* > USER, reward_points, street, area, district
    STAFF: user_id* > USER, role
    EDUCATOR: user_id* > USER, bio, expertise`,
  'Suppliers and stock': `
    SUPPLIER: supplier_id*, name, phone
    SUPPLIER_BRAND: supplier_id* > SUPPLIER, brand*
    SUPPLIER_COMPONENT: supplier_id* > SUPPLIER, available_component* > COMPONENT
    RESTOCK: component_id* > COMPONENT, supplier_id* > SUPPLIER, restock_date*, staff_id > STAFF, quantity`,
  'Reviews': `
    REVIEW: customer_id* > CUSTOMER, component_id* > COMPONENT, rating, comment`,
  'Cart and orders': `
    CART: cart_id*, created_at, customer_id > CUSTOMER
    CART_ITEM: cart_id* > CART, component_id* > COMPONENT, quantity
    ORDER: order_id*, order_date, status, ship_to, customer_id > CUSTOMER, voucher_code > VOUCHER
    ORDER_ITEM: order_id* > ORDER, component_id* > COMPONENT, quantity, unit_price
    VOUCHER: code*, discount, expiry
    TRANSACTION: txn_id*, method, amount, paid_at, order_id > ORDER
    SHIPMENT: tracking_no*, courier, delivery_charge, order_id > ORDER`,
  'Projects and tutorials': `
    PROJECT: project_id*, title, difficulty, circuit_diagram, based_on > PROJECT
    PROJECT_STEP: project_id* > PROJECT, step*
    PROJECT_TOOL: project_id* > PROJECT, tool*
    REQUIRES: project_id* > PROJECT, component_id* > COMPONENT, quantity
    TUTORIAL: tutorial_id*, title, content, video_url, educator_id > EDUCATOR
    COMPONENT_NEEDED: tutorial_id* > TUTORIAL, component_id* > COMPONENT
    FEATURES: tutorial_id* > TUTORIAL, project_id* > PROJECT`,
};

// The database uses another name for these: the first two are reserved words in SQL, the other two say more this way.
const SQL_NAME: Record<string, string> = {
  USER: 'users',
  ORDER: 'orders',
  COMPONENT_NEEDED: 'tutorial_components',
  FEATURES: 'tutorial_featured_in',
};
const sql = (root.folders.find((f) => f.name === 'db.init')?.files ?? [])
  .filter((f) => f.name.includes('schema.tables.'))
  .map((f) => f.text)
  .join('\n');
const inDatabase = new Set([...sql.matchAll(/^CREATE TABLE (\w+)/gm)].map((m) => m[1]));

export const areas = Object.entries(diagram).map(([name, lines]) => {
  const tables = lines.trim().split('\n').map((line) => {
    const [table, columns] = line.trim().split(': ');
    return {
      name: table,
      built: inDatabase.has(SQL_NAME[table] ?? table.toLowerCase()),
      columns: columns.split(', ').map((c) => {
        const [column, references] = c.split(' > ');
        return { name: column.replace('*', ''), primary: column.endsWith('*'), references };
      }),
    };
  });
  return { name, tables, built: tables.filter((t) => t.built).length };
});
export const total = areas.reduce((n, a) => n + a.tables.length, 0);
export const totalBuilt = areas.reduce((n, a) => n + a.built, 0);

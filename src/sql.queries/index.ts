






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  QUERIES:  all the SQL of the website                 │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. A page needs something from the database, for example the parts that are running low.
 * 2. It calls a function from this folder, like G12_get_LowStock().
 * 3. That function gives the SQL to G12_query(), and G12_query() sends it to MariaDB (.db.ts).
 * 4. The rows come back, and the page draws them.
 *
 * Pages import everything from '../sql.queries', which is this file. It only passes on what the files below have.
 *
 *
 * How is each file built?
 *
 * Every section goes: types, then the SQL, then the functions that run it.
 * Functions that only run one SQL are a single line, stacked like a table. The long ones have their SQL right above them.
 * The SQL is exported too, because every page shows the SQL that it ran, in "SQL behind this page".
 *
 *
 * Names
 *
 *      SQL_LOW_STOCK           the text of one SQL command
 *      G12_sqlInventory()      makes that text, when it isn't always the same
 *      G12_get_LowStock()      runs it, and only reads. It gives back what is in the tables
 *      G12_calc_CartTotal()    the answer is a number that MariaDB works out, with SUM(), COUNT() or AVG()
 *      G12_removeFrom_Cart()   everything else: what it does, _, then what it does that to
 *      DB_TPartRow             a type. Named like in Blender's GHOST (GHOST_TEventType): where it's from, _T, then the name
 *
 * G12_ is in front of every function in this folder. We are Group 12, so it means: we made this one, it isn't from a library.
 *
 *
 * How do we write the SQL?
 *
 *      const SQL_PINS: string = `
 *          SELECT pin_no, label
 *          FROM pin
 *      `;
 *
 * Always 4 spaces from the edge, also inside of a function, because some of them are put together from two pieces.
 * If it fits on one line, it stays on one line. Pages take the extra spaces off before they show it (src/sql.run/sql-clean.ts).
 *
 *
 * What is the ? in the SQL?
 *
 * We never write what somebody typed into the SQL ourselves, or they could type SQL and we would run it.
 * We write a ? there, and send the value next to it, in a list. The first ? gets the first value, and so on.
 *
 *
 * What is G12_transaction()?
 *
 * Some things need more than one command, like an order: save it, take the money, lower the stock.
 * G12_transaction() runs all of them together. If one fails, none of them is saved.
 *
 * 1. We write the commands in a function called work(), and give it to G12_transaction().
 * 2. work() has to use db.G12_query(), not G12_query(). Only db belongs to the transaction.
 * 3. G12_transaction() can run work() again from the start, if two customers got in each other's way.
 *    So work() must only touch the database, and never change anything outside of itself.
 *
 *
 * What is FOR UPDATE?
 *
 * It locks the rows that we read. Everybody else who wants them has to wait until our transaction ends.
 * We always lock in this order: order or ticket, then customer, then the parts by their id.
 * If two transactions locked in a different order, each could wait for the other one forever.
 */

// .db.ts and shared.ts aren't here, so that pages can't run SQL of their own. .db.ts is the connection, shared.ts is what the files below have in common.
// Two files must never import from each other, or one of them starts before the other is ready. Only "import type" can go both ways.

export * from './parts';                // parts, and the lists on the home page
export * from './parts.categories';     // the drawers, and the breadcrumb
export * from './parts.reviews';        // reviews
export * from './schematics';           // the circuits on a part's page
export * from './search';              // the search page and the lists in the categories: filters, sorting
export * from './.subtypes';           // the six kinds of parts, with the table and columns of each
export * from './users';                // accounts, and what kind of user it is: customer, staff, educator
export * from './users.sessions';       // staying logged in
export * from './users.numbers';        // phone numbers
export * from './users.educators';      // the profile of an educator
export * from './ed.tutorials';         // tutorials, and how their educator changes them
export * from './ed.projects';          // projects
export * from './ed.tutorials.addToCart'; // "Add all to cart", for tutorials and projects

export * from './cart';                 // the cart
export * from './voucher';              // voucher codes, and what they take off the cart
export * from './wallet';               // the wallet and reward points
export * from './orders';               // the orders of a customer, and the orders page of the staff
export * from './orders.shipment';      // couriers, and tracking
export * from './orders.statusUpdate';  // shipped, delivered or cancelled
export * from './checkout';             // G12_place_Order(): turns the cart into an order
export * from './tickets';              // refunds and support messages

export * from './companies';            // brands and manufacturers, and the names of all companies

export * from './parts.inventory';           // for the staff: all parts with their stock, and the choices in their forms
export * from './parts.inventory.update';    // adding and editing parts
export * from './parts.inventory.restock';   // new deliveries
export * from './parts.inventory.supplier';  // suppliers, and what they can deliver

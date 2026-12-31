# Electro2077

An electronics component store for the CSE370 lab project, built from
`370 - 26fa - S12 G12 - EER + Schema.drawio`.
Phase 1 covers categories and components. Phase 2 adds staff inventory, suppliers and reviews.
Visitors can register, log in and log out. Customers have a cart and an order history, and can check out. Tutorials show a video and the parts they need. Projects have steps, tools, parts and a cost.

Stack: Astro (server-rendered) + MySQL/MariaDB through `mysql2`.

## Run it

1. Start MySQL or MariaDB.
2. Copy `.env.example` to `.env` and fill in your database login.
3. Install, build the database, start the site:

```sh
npm install
npm run db:init      # only the first time: makes the electro2077 database, with the sample data
npm run dev          # http://localhost:4322, and on your Wi-Fi at http://<this PC's IP>:4322
```

`npm run db:init` changes nothing if the database is already there. To start over, run `npm run db:reset`: it deletes the
database, with all accounts and orders in it, and makes it again.

## Pages

| URL | Shows |
| :-- | :-- |
| `/` | Top-level categories as cabinet drawers, parts running low, recent price changes |
| `/category/:id` | Breadcrumb, subcategories, every part in the category and below it, sort and stock filters |
| `/component/:id` | Price, stock, subtype specs, schematic, pinout, price history, alternatives, photos |
| `/search?q=` | Parts whose name, description, package or category matches |
| `/register`, `/login` | Create a customer account, log in. The header has the log out button (`POST /logout`) |
| `/cart` | Customers only. Parts in the cart, change quantities, remove parts, apply a voucher code, total. Parts are added from `/component/:id` or the button in any list of parts (`POST /cart/add`) |
| `/cart/checkout` | Customers only. Address, courier and payment method, then places the order. No real payment is taken |
| `/track?no=` | Where an order is, by tracking number. No login; shows only the courier, order date and status |
| `/account` | Your name, email, phone numbers (add and remove, up to 5) and order history with payments and shipments. Pending orders can be cancelled here. Orders are for customers only. Educators also see their expertise, bio and tutorials |
| `/tutorials`, `/tutorials/:id` | Every tutorial; one tutorial with the components needed (and “Add all to cart”), its video and a cost table. The educator who wrote it can change the video link, the parts and their quantities, and the projects it is featured in there |
| `/projects`, `/projects/:id` | Every project with its cost; one project with its tools, parts, steps, cost today and a year ago, the project it is based on, and the tutorials for it. `?builds=3` multiplies the parts and costs, and “Add all to cart” adds that many. Projects are added in the database |
| `/wallet` | Customers only. Wallet balance and history, add money (simulated), turn reward points into money |
| `/support` | Phone number and email address, with links to tracking and requests |
| `/requests` | Customers only. Ask for a refund of a delivered order (`?order=`), send support a message, both with files. Lists your tickets, and opens one by its number (`?ticket=`) |
| `/requests/:id` | One ticket: the conversation, its files, and a box to write back. For the customer who asked and for staff, who also approve or reject a refund here |
| `/requests/file/:id` | One file of a ticket, for the same people |
| `/staff` | Staff only. Stock of every part, low-stock filter, latest restocks |
| `/staff/orders` | Staff only. Orders to send or deliver, with the customer's phone numbers, mark them shipped, then delivered (cash is then marked paid and the customer gets reward points) |
| `/staff/requests` | Staff only. The customers' tickets: the ones to answer, and the answered ones |
| `/staff/new` | Staff only. Add a part and its one subtype row |
| `/staff/component/:id` | Staff only. Log a restock, edit the part's details, see its restock history |
| `/wip` | What is left to build, on one screen, with short notes under it (`src/pages.wip/notes/*.mdx`). The list is `src/pages.wip/todo.md` and the look is `src/pages.wip/settings.json`. On the computer running the dev server you can tick, add, rename (double-click) and delete steps, pick what to do now, set due dates and tag who worked on an item |
| `/wip/old` | The longer first plan: design, tables, notes and change log. Files are in `src/pages.wip/old/` and `src/pages.wip/log/` |
| `/code`, `/code/:path` | Public, read-only view of the files in `db.init/` and `src/` as a folder tree, with copy, download and links to a line (`#L40`) |
| `/suppliers`, `/suppliers/:id` | Staff only. Suppliers, their brands and the parts they can supply, deliveries from them |

`/component/:id` also shows reviews. Customers can post, change or delete their own review there.

Each page has a "SQL behind this page" section at the bottom that shows the exact queries it ran.

## Database

`db.init/` is only the starting point: `npm run db:init` (the first time) and `npm run db:reset` (to start over) build the database from it. The site saves accounts, orders and changes in MariaDB, never in these files.

- `db.init/schema.tables.sql`: makes the empty database, and lists the files with the tables in the order they run: `ext.…companies` (not in the ER diagram, but components and suppliers point to it), `components`, `people`, `suppliers`, `cart.orders`, `project.tutorials`, then the tables that are not in the ER diagram, in files that start with `ext.`: `people.session`, `people.wallet`, `support`, `project.tutorials`, `components.schematics`. A new file also goes in the list in `scripts/db.reset.ts`.
- `db.init/schema.tables.components.sql`: the tables for CATEGORY, COMPONENT, COMPONENT_IMAGE, PIN, PRICE_HISTORY and the six component subtypes (RESISTOR, CAPACITOR, IC, MICROCONTROLLER, SENSOR, MODULE).
- `db.init/data.components.sql`: the first 32 COMPONENT rows. `db.init/data.sql`: their 22 categories, subtypes, pins and price history. Prices are in taka.
- `db.init/data.components.more.sql`: 38 more parts and 8 more categories, with their subtypes, pins, brands and suppliers. Their prices are guesses. A database that already has data can run this file on its own, once; the command is at its top.
- `db.init/data.components.images.sql`: one photo per part (COMPONENT_IMAGE), for 30 of the first 32 parts. The files are in `db.init/images/`, and the database only has their names. `credits.json` there says who made each photo and under which license; the part's page shows it. A database that already has data can run this file on its own.
- `db.init/ext.schema.tables.components.schematics.sql` and `db.init/data.components.schematics.sql`: SCHEMATIC, a typical circuit for 15 of the parts, and SCHEMATIC_PART, which shop part is R1, C1 and so on in it (neither is in the ER diagram). `schematic.drawing` is the picture as text, one line per symbol or wire; how to write one is at the top of `src/schematics/drawing.ts`. The symbol of a part isn't stored, `src/schematics/symbol.ts` makes it from the subtype and the PIN rows. A database that already has data can run both files once, in this order; the commands are at their tops.
- The subtypes are a disjoint, total specialization: each component has exactly one subtype row.
- Trigger `trg_component_price_log` adds a PRICE_HISTORY row whenever a component's price changes.
- Category pages use recursive CTEs (`WITH RECURSIVE`) to walk the category tree.

### Phase 2 tables

- USERS (the diagram's USER; `USER` is a reserved word), CUSTOMER, STAFF and EDUCATOR share `user_id` as an overlapping specialization. Registering makes a customer; staff and educators are added in the database.
- TUTORIAL: written by one educator, who can't be deleted while they have tutorials. `video_url` is optional; YouTube videos play on the page, other sites get a link (`src/lib/video.ts`). TUTORIAL_COMPONENTS_EXTRA (not in the ER diagram) lists what this shop doesn't sell, with an estimated price. TUTORIAL_COMPONENTS (m:n, the diagram's COMPONENT_NEEDED) lists the parts a tutorial uses; its `quantity` is not in the ER diagram, but the cost table needs it. The cost is derived from today’s prices, never stored. TUTORIAL_FEATURED_IN (m:n, the diagram's FEATURES) links a tutorial to the projects it is for.
- PROJECT, PROJECT_STEP and PROJECT_TOOL (multivalued attributes), REQUIRES (m:n with COMPONENT, with a quantity). `based_on` points to another project. `circuit_diagram` is a path under `public/`. `project_step.step_no` is not in the ER diagram; it keeps the steps in order. Neither are `quantity`, `est_price` and `reusable` in PROJECT_TOOL, which give an estimate for the tools and extras this shop doesn't sell. The total cost is derived. The cost a year ago comes from PRICE_HISTORY: a part's price then is the old price of the first change since. `db:reset` reports projects that require no parts.
- USER_PHONE (multivalued attribute): one row per user and number, saved as `+` and digits.
- COMPANY, BRAND and MANUFACTURER (not in the ER diagram): BRAND, MANUFACTURER and SUPPLIER are an overlapping specialization of COMPANY, which has the name. `component.brand_id` and `component.manufacturer_id` are optional. A database from before 2026-12-31 needs `scripts/db.update.companies.sql` once; how to run it is at its top.
- SUPPLIER (`supplier_id` is its `company_id`), SUPPLIER_BRAND (the diagram's multivalued attribute, here m:n with BRAND), SUPPLIER_COMPONENT (m:n with COMPONENT, column `available_component` as in the diagram).
- RESTOCK: staff logs a delivery of a component from a supplier. The site inserts the row and adds the quantity to `component.stock_qty` in one transaction (`G12_transaction()` in `src/sql.queries/.db.ts`). Stock goes up through restocks, cancelled orders and returned parts, and down only through checkout.
- REVIEW: one row per customer and component, rating 1 to 5 enforced by a CHECK.
- USER_SESSION: who is logged in on which browser. The site needs it; it is not in the ER diagram.
- CART and CART_ITEM: one cart per customer, made when they first add a part. A quantity can't go above the stock at that moment, but the cart doesn't reserve stock.
- ORDER (table `orders`) and ORDER_ITEM: `unit_price` and `ship_to` are copies from the day of the order, so later price or address changes don't touch old orders. The total is derived, so it is calculated, not stored.
- VOUCHER: `discount` is read as a percent off the parts, not the delivery, and a code works through its expiry day. The code applied in the cart is kept in a cookie and checked again on every load; checkout saves it in `orders.voucher_code`. Order totals use the voucher's current percent, so don't edit a voucher that has been used: add a new code. Sample codes: `WELCOME10`, `LAB25`, and the expired `MONSOON15`.
- TRANSACTION: one payment per order (`order_id` is unique). `method` is bkash, nagad, card, wallet or cash; `amount` is what was charged that day. Cash on delivery has no `paid_at` until staff mark the order delivered.
- SHIPMENT: one per order (`order_id` is unique), made at checkout. The customer picks a courier; names and charges are in `COURIERS` in `src/sql.queries/orders.shipment.ts`. `tracking_no` is a random number made by the site, not by the courier. Progress is `orders.status`; the diagram has no columns for the shipped and delivered dates.
- WALLET_ENTRY (not in the ER diagram): money in and out of a customer's wallet, as positive and negative amounts. The balance is their sum, never stored. A wallet payment must cover the whole order.
- Reward points (`customer.reward_points`): 1 point per ৳100 paid for parts, not delivery, given when staff mark the order delivered. On `/wallet`, 1 point becomes ৳1. The rates are `TAKA_PER_POINT` in `src/sql.queries/orders.ts` and `TAKA_FOR_POINT` in `src/sql.queries/wallet.ts`.
- Cancelling (`G12_cancel_Order()`): the customer can cancel while an order is pending. The parts go back in stock and anything paid, delivery included, goes to the wallet.
- TICKET (not in the ER diagram): refund requests (`kind = 'refund'`, one per delivered order) and support messages (`kind = 'help'`). The first message is in TICKET, the conversation after it in TICKET_MESSAGE, and the files of both in TICKET_FILE, in the database itself, because a folder under `public/` would show them to everybody. Up to 4 files of 5 MB per message and 20 per ticket: pictures, PDF and text, checked by their first bytes (`src/lib/uploads.ts`). An approved refund (`G12_decide_Refund()`) puts what was paid for the parts, not delivery, in the wallet and takes back the points the order earned; points already turned into money come off the refund. Staff say whether the parts go back in stock, and can't decide their own requests. The order stays `delivered`.
- Checkout (`G12_place_Order()` in `src/sql.queries/checkout.ts`) saves the order, its items, the payment and the shipment, lowers the stock and empties the cart in one database transaction. It locks the parts first, so two people can't buy the last one, and it refuses if the total is no longer what the customer saw.
- `db.init/data.user.sql` holds the sample users, suppliers, restocks, reviews, vouchers, orders, payments, shipments, educators, tutorials and projects.

### Accounts

- Registering adds a USERS row and a CUSTOMER row. Staff are only made in the database, by adding a STAFF row.
- Passwords need 8 characters. The "Dev mode" switch on `/register` lifts that for the account being made, to make demos quicker. It gives no extra rights.
- Usernames and emails are both unique, and either one works for logging in. `users.username` is not in the ER diagram.
- `users.password` holds a scrypt hash (`src/lib/password.ts`).
- Logging in puts a random token in a cookie for 7 days and its SHA-256 in USER_SESSION (`src/lib/session.ts`). Logging out deletes the row, so the token stops working.
- `src/middleware.ts` turns the cookie into `Astro.locals.actor` on every request. Roles come from the CUSTOMER and STAFF tables.

Sample accounts, all with the password `electro2077` on a local MariaDB:

| Username | Email | Role |
| :-- | :-- | :-- |
| `nusrat` | `nusrat.jahan@example.com` | Customer |
| `tanvir` | `tanvir.ahmed@example.com` | Customer |
| `mahmudul` | `mahmudul.hasan@example.com` | Customer |
| `rafi` | `rafi.chowdhury@example.com` | Staff |
| `sadia` | `sadia.islam@example.com` | Staff and customer |

On any other database they are locked until you set `DEMO_PASSWORD` and run `npm run db:reset`, which rebuilds everything.

## Photos

COMPONENT_IMAGE rows hold paths such as `/images/components/esp32-devkit.jpg`. Put the files in `public/images/components/`. Parts without a photo show an empty frame.

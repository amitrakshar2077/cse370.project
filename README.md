# Electro2077

An electronics component store for the CSE370 lab project, built from
`370 - 26fa - Section12 - EER + Schema.drawio`.
Phase 1 covers categories and components. Phase 2 adds staff inventory, suppliers and reviews.
Visitors can register, log in and log out. Customers have a cart and an order history. Checkout, projects and tutorials come later.

Stack: Astro (server-rendered) + MySQL/MariaDB through `mysql2`.

## Run it

1. Start MySQL or MariaDB.
2. Copy `.env.example` to `.env` and fill in your database login.
3. Install, build the database, start the site:

```sh
npm install
npm run db:reset     # drops and recreates the electro2077 database, then loads sample data
npm run dev          # http://localhost:4322, and on your Wi-Fi at http://<this PC's IP>:4322
```

## Pages

| URL | Shows |
| :-- | :-- |
| `/` | Top-level categories as cabinet drawers, parts running low, recent price changes |
| `/category/:id` | Breadcrumb, subcategories, every part in the category and below it, sort and stock filters |
| `/component/:id` | Price, stock, subtype specs, pinout, price history, alternatives, photos |
| `/search?q=` | Parts whose name, description, package or category matches |
| `/register`, `/login` | Create a customer account, log in. The header has the log out button (`POST /logout`) |
| `/cart` | Customers only. Parts in the cart, change quantities, remove parts, total. Parts are added from `/component/:id` or the button in any list of parts (`POST /cart/add`) |
| `/account` | Your name, email and order history. Orders are for customers only |
| `/staff` | Staff only. Stock of every part, low-stock filter, latest restocks |
| `/staff/new` | Staff only. Add a part and its one subtype row |
| `/staff/component/:id` | Staff only. Log a restock, edit the part's details, see its restock history |
| `/wip` | What is left to build, on one screen, with short notes under it (`src/wip/notes/*.md`). The list is `src/wip/todo.md` and the look is `src/wip/settings.json`. On the computer running the dev server you can tick, add, rename (double-click) and delete steps, pick what to do now, set due dates and tag who worked on an item |
| `/wip/old` | The longer first plan: design, tables, notes and change log. Files are in `src/wip/old/` and `src/wip/log/` |
| `/code`, `/code/:path` | Public, read-only view of the files in `db/` and `src/` as a folder tree, with copy, download and links to a line (`#L40`) |
| `/suppliers`, `/suppliers/:id` | Staff only. Suppliers, their brands and the parts they can supply, deliveries from them |

`/component/:id` also shows reviews. Customers can post, change or delete their own review there.

Each page has a "SQL behind this page" section at the bottom that shows the exact queries it ran.

## Database

- `db/schema.tables.sql`: the tables for CATEGORY, COMPONENT, COMPONENT_IMAGE, PIN, PRICE_HISTORY and the six component subtypes (RESISTOR, CAPACITOR, IC, MICROCONTROLLER, SENSOR, MODULE).
- `db/components.sql`: the 32 COMPONENT rows. `db/data.sql`: 22 categories, subtypes, pins and price history. Prices are in taka.
- The subtypes are a disjoint, total specialization: each component has exactly one subtype row.
- Trigger `trg_component_price_log` adds a PRICE_HISTORY row whenever a component's price changes.
- Category pages use recursive CTEs (`WITH RECURSIVE`) to walk the category tree.

### Phase 2 tables

- USERS (the diagram's USER; `USER` is a reserved word), CUSTOMER and STAFF share `user_id` as an overlapping specialization. EDUCATOR comes with tutorials.
- SUPPLIER, SUPPLIER_BRAND (multivalued attribute), SUPPLIER_COMPONENT (m:n with COMPONENT, column `available_component` as in the diagram).
- RESTOCK: staff logs a delivery of a component from a supplier. The site inserts the row and adds the quantity to `component.stock_qty` in one transaction (`transaction()` in `src/lib/db.ts`). Stock changes only through restocks, so the log always adds up.
- REVIEW: one row per customer and component, rating 1 to 5 enforced by a CHECK.
- USER_SESSION: who is logged in on which browser. The site needs it; it is not in the ER diagram.
- CART and CART_ITEM: one cart per customer, made when they first add a part. A quantity can't go above the stock at that moment, but the cart doesn't reserve stock.
- ORDER (table `orders`) and ORDER_ITEM: `unit_price` and `ship_to` are copies from the day of the order, so later price or address changes don't touch old orders. The total is derived, so it is calculated, not stored. VOUCHER exists because `orders.voucher_code` references it. Nothing on the site creates orders yet; the sample ones come from `db/data.user.sql`.
- `db/data.user.sql` holds the sample users, suppliers, restocks and reviews.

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

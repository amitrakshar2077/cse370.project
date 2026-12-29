# Electro2077

An electronics component store for the CSE370 lab project, built from
`370 - 26fa - Section12 - EER + Schema.drawio`.
Phase 1 covers categories and components. Phase 2 adds staff inventory, suppliers and reviews.
Login, carts, orders, projects and tutorials come later.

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
| `/switch-user` | Pick which demo account you are acting as (stand-in for login) |
| `/staff` | Staff only. Stock of every part, low-stock filter, latest restocks |
| `/staff/new` | Staff only. Add a part and its one subtype row |
| `/staff/component/:id` | Staff only. Log a restock, edit the part's details, see its restock history |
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
- `db/shop.sql` holds the sample users, suppliers, restocks and reviews.

### Demo accounts (no login yet)

`/switch-user` stores the chosen user id in a cookie, and `src/middleware.ts` turns it into `Astro.locals.actor`. Roles come from the CUSTOMER and STAFF tables. **Anyone can pick any account, so this is for the lab only: replace the lookup in `src/middleware.ts` with real login before the site is public.** The seeded passwords are placeholders and are not checked.

## Photos

COMPONENT_IMAGE rows hold paths such as `/images/components/esp32-devkit.jpg`. Put the files in `public/images/components/`. Parts without a photo show an empty frame.

# Electro2077

An electronics component store for the CSE370 lab project, built from
`370 - 26fa - Section12 - EER + Schema.drawio`.
Phase 1 covers categories and components. Users, orders, carts, suppliers, projects and tutorials come later.

Stack: Astro (server-rendered) + MySQL/MariaDB through `mysql2`.

## Run it

1. Start MySQL or MariaDB.
2. Copy `.env.example` to `.env` and fill in your database login.
3. Install, build the database, start the site:

```sh
npm install
npm run db:reset     # drops and recreates the electro2077 database, then loads sample data
npm run dev          # http://localhost:4321 (use --port 4322 if that port is taken)
```

## Pages

| URL | Shows |
| :-- | :-- |
| `/` | Top-level categories as cabinet drawers, parts running low, recent price changes |
| `/category/:id` | Breadcrumb, subcategories, every part in the category and below it, sort and stock filters |
| `/component/:id` | Price, stock, subtype specs, pinout, price history, alternatives, photos |
| `/search?q=` | Parts whose name, description, package or category matches |

Each page has a "SQL behind this page" section at the bottom that shows the exact queries it ran.

## Database

- `db/schema.tables.db`: the tables for CATEGORY, COMPONENT, COMPONENT_IMAGE, PIN, PRICE_HISTORY and the six component subtypes (RESISTOR, CAPACITOR, IC, MICROCONTROLLER, SENSOR, MODULE).
- `db/components.db`: the 32 COMPONENT rows. `db/data.db`: 22 categories, subtypes, pins and price history. Prices are in taka.
- The `.db` files are plain SQL text, not SQLite files.
- The subtypes are a disjoint, total specialization: each component has exactly one subtype row.
- Trigger `trg_component_price_log` adds a PRICE_HISTORY row whenever a component's price changes.
- Category pages use recursive CTEs (`WITH RECURSIVE`) to walk the category tree.

## Photos

COMPONENT_IMAGE rows hold paths such as `/images/components/esp32-devkit.jpg`. Put the files in `public/images/components/`. Parts without a photo show an empty frame.

-- Electro2077 · the database, before its tables
-- Source: "Relational Schema (8A)" page of 370 - 26fa - S12 G12 - EER + Schema.drawio
-- Runs on MySQL 8+ and MariaDB 10.5+.
--
-- The tables are in the files below. They have to run in this order, because a table comes after the ones it points to.
-- `npm run db:reset` runs them all; its list is in scripts/db.reset.mjs.
--   1. schema.tables.components.sql              Components
--   2. schema.tables.people.sql                  People
--   3. schema.tables.suppliers.sql               Suppliers
--   4. schema.tables.cart.orders.sql             Cart and reviews, Orders
--   5. schema.tables.project.tutorials.sql       Projects, Tutorials
--
-- Tables that are not in the diagram, in files that start with ext.:
--   6. ext.schema.tables.people.session.sql      Login sessions
--   7. ext.schema.tables.people.wallet.sql       Wallet
--   8. ext.schema.tables.support.sql             Support tickets
--   9. ext.schema.tables.project.tutorials.sql   Tutorial extras
--
-- The groups in 1 to 5 are the ones in "Schema Remake.pdf".

DROP DATABASE IF EXISTS electro2077;
CREATE DATABASE electro2077 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE electro2077;

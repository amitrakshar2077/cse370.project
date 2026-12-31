-- Electro2077 · the database, before its tables
-- Source: "Relational Schema (8A)" page of 370 - 26fa - S12 G12 - EER + Schema.drawio
-- Runs on MySQL 8+ and MariaDB 10.5+.
--
-- The tables are in the files below. They have to run in this order, because a table comes after the ones it points to.
-- `npm run db:reset` runs them all; its list is in scripts/db.reset.ts.
--   1. ext.schema.tables.companies.sql           Companies: not in the diagram, but Components and Suppliers point to it
--   2. schema.tables.components.sql              Components
--   3. schema.tables.people.sql                  People
--   4. schema.tables.suppliers.sql               Suppliers
--   5. schema.tables.cart.orders.sql             Cart and reviews, Orders
--   6. schema.tables.project.tutorials.sql       Projects, Tutorials
--
-- Tables that are not in the diagram, in files that start with ext.:
--   7. ext.schema.tables.people.session.sql      Login sessions
--   8. ext.schema.tables.people.wallet.sql       Wallet
--   9. ext.schema.tables.support.sql             Support tickets
--  10. ext.schema.tables.project.tutorials.sql   Tutorial extras
--  11. ext.schema.tables.components.schematics.sql   Schematics of the parts
--
-- The groups in 2 to 6 are the ones in "Schema Remake.pdf".

DROP DATABASE IF EXISTS electro2077;
CREATE DATABASE electro2077 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE electro2077;

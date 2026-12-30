---
title: Still to build
part: The plan
---
In the order they depend on each other. The ones already done stay on the list, marked.

1. **Users and roles.** The `users` table, customer/staff/educator tables, user phones, register, login, logout, and role checks. Almost everything below depends on this. <span class="tag built">Built</span>
2. **Staff inventory.** Pages to add and edit components, and to log restocks (supplier, quantity, date), which update stock. <span class="tag built">Built</span>
3. **Suppliers.** Supplier, supplier brands, and supplier components tables, plus the pages that use them. <span class="tag built">Built</span>
4. **Cart.** `cart` and `cart_item` tables, with add, update and remove. <span class="tag">Not started</span>
5. **Orders and checkout.** The `orders` and `order_item` tables (storing unit price at purchase time), vouchers, transaction, shipment, reward points, and stock reduction. Do the whole checkout in one database transaction. <span class="tag">Not started</span>
6. **Reviews.** One rating and comment per customer per component, plus an average rating on component pages. <span class="tag built">Built</span>
7. **Projects.** Projects with tools needed, required components and quantities, a derived total cost, and "based on" links between projects. <span class="tag built">Built</span>
8. **Tutorials.** Educator-written tutorials with a video URL, linked to featured projects and the components needed, ending in an "add all to cart" action. <span class="tag partly">Partly built</span>
   - **Done:** educators, pages to read tutorials, video links, components needed with quantities, "add all to cart", the cost table and featured projects.
   - **Left:** writing new ones on the site.

### Also open

- **Part photos.** The `component_image` table exists but is empty, so parts show an empty frame.
- **Hosting.** Not chosen yet. The site runs on MariaDB/MySQL on our own computer for now.

> **Before the site goes public:** anyone can pick any demo account, staff included. Login has to come first.

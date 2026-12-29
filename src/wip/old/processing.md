---
title: Working notes
part: Background
---
Notes from building phase 2, kept in full. They describe the project as it was then.

### While building

1. I'll start by reading the rest of the project (layout, components, Postgres schema, styles) so the new pages match what's there.
2. Root is available here, so I'll try installing MariaDB (your lab's database) to test the new code for real.
3. MariaDB installed. I'll write the database changes first (new tables, seed data, and a transaction helper for restocks), then the pages.
4. Now the interface: shared styles, the header, a form-fields component, and the staff, supplier and review pages.
5. `db:reset` runs cleanly on MariaDB with the new tables. Now I'll start the site and exercise every new action over HTTP.
6. Astro 7 checks the `Sec-Fetch-Site` header (browsers always send it), so my curl tests need to send it too. Running the full test suite now.
7. Everything passes on MariaDB. Your project also supports PostgreSQL (Supabase), and I changed that schema and added a dialect-specific code path (`RETURNING`), so I'll test that too.
8. That `pkill -f` matched its own command line and killed the shell. Rerunning without it (the old processes are already gone).
9. Both databases pass. Last steps: update the README, try a type-check, and package the project.

### What was added

Staff inventory, suppliers and reviews are added to your Astro project, packaged in `cse370_project-phase2.zip`. I tested every flow against both MariaDB and PostgreSQL, and all of it works on both. I didn't open the pages in a browser, so check the layout by eye.

**Setup:** run `npm run db:reset` again to load the new tables and sample data, then `npm run dev`.

### Staff inventory

- `/staff` shows every part's stock, emptiest first, with a "parts under 10" filter and the latest restocks.
- `/staff/component/:id` lets staff log a restock and edit the part. Only suppliers listed for that part can be chosen. The restock row and the stock increase are saved in one transaction.
- Stock changes only through restocks, so the log always adds up. Changing a price still creates a price-history row through your existing trigger.
- `/staff/new` adds a part together with its subtype row.

### Suppliers

- `/suppliers` lists suppliers, with a form to add one.
- `/suppliers/:id` edits contact details and brands, manages which parts the supplier can supply, and shows deliveries from them.
- Both supplier pages are staff-only.

### Reviews

- The part page now shows the average rating and all reviews.
- Customers can post, change or delete their own review, one per part.

### Decisions to check

- **Demo accounts instead of login.** Reviews and restocks need to know who is acting, but login isn't built yet. `/switch-user` lets you pick a seeded account (customers, staff, and Sadia, who is both) and stores the choice in a cookie. Anyone can pick any account, so this must be replaced with real login before the site is public. The one place to swap is `src/middleware.ts`.
- **Extra tables.** I added `users`, `customer` and `staff`, because restocks and reviews point at them. `educator` waits for tutorials.
- **Column names.** I followed your diagram, so `supplier_component.available_component` keeps that name even though it's a bit confusing.
- **Transactions.** `src/lib/db.ts` now has a `transaction()` helper that works on both databases. Checkout will need it later.

I also updated the README and the Postgres schema and reset script. Your EER diagram should now show the price-history table and trigger, plus the tables above.

Next is login, which would replace the demo-account switcher.

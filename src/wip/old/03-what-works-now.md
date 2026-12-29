---
title: What works now
part: The plan
---
| Who | What they can do |
| :-- | :-- |
| **Anyone** | [Browse the categories](/), search, and open a part to see its specs, pinout, price history, alternatives and reviews |
| **Visitors** | Also [create an account](/register) and [log in](/login) |
| **Customers** | Also fill a [cart](/cart), see their [order history](/account), and post, change or delete their own reviews |
| **Staff** | [See all stock](/staff), log restocks, add and edit parts, and [manage suppliers](/suppliers) |

To try a role, log in with a sample account from the README. To read the source, open [`/code`](/code).

### How it's built

1. **Astro and TypeScript.** Pages are rendered on the server, which asks the database on each visit.
2. **Hand-written SQL, no ORM.** Store pages show the queries they ran under "SQL behind this page".
3. **Two databases, one set of queries.** MariaDB/MySQL for the lab, PostgreSQL for hosting. `DB_CLIENT` picks one.

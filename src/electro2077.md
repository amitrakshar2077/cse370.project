---
class: "REY_Academia2"
---




# Running the `electro2077` database on your own PC

You cloned the project, you run `npm run dev`, and the pages can't load any parts or prices. That's because Git only gives you the code. The database runs in a separate program called **MariaDB**, and every PC needs its own.

```
browser  ==>  website (npm run dev, port 4322)  ==>  MariaDB (port 3306)  ==>  files on your disk
```

You only have to set this up once. After that, MariaDB starts by itself together with Windows.


## Set it up

### Step 1. Install MariaDB

We use version 12.3. Run this in PowerShell, and an installer window opens:

```powershell
winget install --id MariaDB.Server --exact --version 12.3.3.0 --interactive
```

You can also download it from [mariadb.org/download](https://mariadb.org/download/). Click through the installer, and look out for these three things:

- **Root password:** `root` is the admin user of the database. You can leave it without a password, or choose one and remember it for step 3.
- **Install as service:** keep this on. A service is a program that Windows runs in the background, so you never have to start MariaDB yourself.
- **Port:** keep `3306`.

> **Already have XAMPP or MySQL?** Then port 3306 is probably taken. Either stop that one, or give MariaDB another port, like `3307`, and write the same number in step 3.

### Step 2. Get the project

You need [Node](https://nodejs.org) 22.23.4 or newer.

```powershell
git clone https://github.com/amitrakshar2077/cse370.project.git
cd cse370.project
npm install
```

### Step 3. Tell the website where the database is

The website reads that from a file called `.env`. It isn't in Git, because everybody has their own. Make yours from the example:

```powershell
copy .env.example .env
```

Then open `.env` and check these lines:

```ini
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=electro2077
```

- **`DB_HOST`**: `127.0.0.1` means "this same PC".
- **`DB_PASSWORD`**: the root password from step 1. Leave it empty if you didn't set one.

### Step 4. Build the database

MariaDB is running now, but there's no `electro2077` in it yet. This command makes it, with all the tables and the sample data from `db.init/`:

```powershell
npm run db:init
```

You only need it once. If the database is already there, it changes nothing.

> **Careful with `npm run db:reset`:** it makes the same database, but it deletes the old one first, with every account, order and price change that you made on the site. Use it only to start over.

### Step 5. Start the website

```powershell
npm run dev
```

Open [localhost:4322](http://localhost:4322). You can log in with a sample account. The password is `electro2077` for all of them:

| Username | Who it is |
| :-- | :-- |
| `nusrat` | a customer |
| `rafi` | staff |
| `sadia` | staff and customer |


## Look inside the database

#### In the browser

Start the website with `npm run dev`, and open [localhost:4322/mysql](http://localhost:4322/mysql). Type your SQL there and press **Run**, or `Ctrl + Enter`.

The **History** box above the editor shows everything you ran, with the results. The newest is at the bottom, and you can scroll up to the older ones. Drag the bar at its bottom to make the box taller, and move the **A** slider to change the text size. It keeps the last 50 runs, or fewer if they have big tables. When you stop `npm run dev`, the history is gone.

You can also type in the History box, like in the terminal. Click in it, write your SQL at the `MariaDB [electro2077]>` line, and press `Enter`:

| Key | What it does |
| :-- | :-- |
| `Enter` | runs it if there is a `;` at the end. If not, you get a new line with `->` |
| `↑` and `↓` | bring back the commands you ran before |
| `Ctrl + C` | throws away what you typed |

Type `clear` to empty the box, or press **Clear** at its top. If a transaction is open, the page first asks you to choose ROLLBACK or COMMIT.

One thing is different from the real terminal. Without an open transaction, every run gets a new connection, so `USE other_database;` and `SET @x = 1;` are forgotten in the next run.

The switch **TRANSACTION - wrap** is on when you open the page. It works like this:

1. You run your first SQL. The page sends `START TRANSACTION;` in front of it, and the **ROLLBACK** and **COMMIT** buttons next to **Run** wake up.
2. You run more SQL, as often as you like. All of it belongs to the same transaction, so `START TRANSACTION;` isn't sent again. You see your changes, but nobody else does.
3. At the end you decide. **COMMIT** saves everything, and **ROLLBACK** undoes everything. The buttons do the same as typing `COMMIT;` or `ROLLBACK;`.

While the transaction is open, a `SELECT` keeps showing the data from the moment of your first `SELECT`. If somebody buys a part on the website, you only see the new stock after COMMIT or ROLLBACK.

> **Don't leave a transaction open.** `npm run db:reset` has to wait for it. And the website has to wait when somebody wants to buy a part that you changed. If you run nothing for 10 minutes, the page undoes the transaction by itself.

To run `DROP`, `ALTER` or `CREATE`, turn off **TRANSACTION - wrap**. A transaction can't undo these, so be careful.

Below the editor there are two lists of queries. Click a query and it goes into the editor. Then press **Run**. Click the title of a list to fold it.

- **Cheat sheet** shows what SQL can do, like joins and groups. To add your own, write it in `src/sql.run/sql-cheatsheet.ts`.
- **Sample queries** answer questions about our shop, by topic: parts, orders, projects and so on. They only read. To add your own, write it in `src/sql.run/sql-samples.ts`.

**Show as: Terminal** prints the results as plain text, the same way as the program in the terminal.

> **For now, the page opens on every device that can open the dev server.** That is everybody on the same Wi-Fi, and everybody who has the link if you share the site through a tunnel. They can read and delete everything, and nobody has to log in. To open it only on the PC that runs the website, set `ANY_DEVICE` to `false` in `src/sql.run/sql-console.ts`.

#### In the terminal

MariaDB comes with a small program where you type SQL. If you installed it somewhere else, change the path:

```powershell
& "C:\Program Files\MariaDB 12.3\bin\mariadb.exe" -u root -p electro2077
```

It asks for the root password. If you have none, just press Enter.

**On REY's PC**, MariaDB is in `C:\nitro`, and `root` has no password, so there's no `-p`:

```powershell
& "C:\nitro\MariaDB 12.3\bin\mariadb.exe" -u root electro2077
```

Then try these:

```sql
SHOW TABLES;                                              -- every table in the database
DESCRIBE component;                                       -- the columns of one table
SELECT name, price, stock_qty FROM component LIMIT 3;     -- the first 3 parts
exit
```

Every command ends with a `;`. If you press Enter and nothing happens, you probably forgot it. Type `;` and press Enter again.

#### Find parts

```sql
SELECT name, price FROM component ORDER BY price DESC LIMIT 5;                          -- the 5 most expensive parts
SELECT name, stock_qty FROM component WHERE stock_qty < 20 ORDER BY stock_qty;          -- parts that are running out
SELECT name, price FROM component WHERE name LIKE '%sensor%';                           -- parts with "sensor" in the name
```

#### Count things

```sql
SELECT COUNT(*) FROM component;                                                         -- how many different parts we sell
SELECT status, COUNT(*) AS orders FROM orders GROUP BY status;                          -- how many orders are pending, shipped, ...
```

#### Put two tables together

`component` only has the number of its category. The name is in the table `category`, so we need a `JOIN`:

```sql
-- how many parts each category has
SELECT c.name AS category, COUNT(*) AS parts
FROM component p
JOIN category c ON c.category_id = p.category_id
GROUP BY c.category_id
ORDER BY parts DESC;

-- the 5 parts that were ordered the most (cancelled orders count too)
SELECT p.name, SUM(i.quantity) AS ordered
FROM order_item i
JOIN component p ON p.component_id = i.component_id
GROUP BY p.component_id
ORDER BY ordered DESC
LIMIT 5;

-- the last 5 price changes
SELECT p.name, h.old_price, h.new_price, h.changed_at
FROM price_history h
JOIN component p ON p.component_id = h.component_id
ORDER BY h.changed_at DESC
LIMIT 5;
```











#### Change something, and undo it

After `START TRANSACTION`, nothing is saved until you say so. So you can try a change, look at it, and take it back:

```sql
START TRANSACTION;
UPDATE component SET price = 999 WHERE component_id = 1;
SELECT name, price FROM component WHERE component_id = 1;                               -- 999.00
SELECT * FROM price_history WHERE component_id = 1 ORDER BY changed_at DESC LIMIT 1;    -- a trigger added this row by itself
ROLLBACK;
SELECT name, price FROM component WHERE component_id = 1;                               -- the old price is back
```

If you want to keep the change, write `COMMIT;` instead of `ROLLBACK;`.

> **Careful:** without `START TRANSACTION`, every change is saved right away, and there's no undo. And never forget the `WHERE`: `UPDATE component SET price = 999;` changes the price of **every** part.


## What if someone deletes something by mistake?

Say you delete a customer by mistake, and you want them back. In a text editor you press Ctrl+Z. MariaDB has no Ctrl+Z: once a `DELETE` is saved, the row is gone.

Git can't bring the customer back either. Git only keeps the history of our code files, and the customer was never in those files.

So people set up the "undo" **before** the mistake happens. These are the usual ways, and real shops use a few of them together:

| Way | It's like | How it works | Do we have it? |
| :-- | :-- | :-- | :-- |
| **Transaction** | Ctrl+Z, until you save | `START TRANSACTION`, then `ROLLBACK` or `COMMIT` | yes |
| **Backup** | an old save file | a copy of the whole database, for example every night | only if you make one |
| **Binary log** | a replay | MariaDB writes down every change, and can replay them on top of a backup | no |
| **System-versioned table** | Git history | MariaDB keeps the old version of every row | no |
| **Soft delete** | the recycle bin | the site only marks a row as deleted, and hides it | no |
| **Fewer rights** | a locked door | the website logs in as a user that can't delete tables | no, we use `root` |

We also have `price_history`. A trigger saves the old price there every time a price changes, so it's like a small Git log, only for prices.

> **For this lab project, a backup is enough.** Make one before you run `npm run db:reset` or try something risky. The command is in "Copy the data to another PC" below.

#### The one that works like Git

You turn it on for one table at a time. We haven't turned it on in this project, so this is only to show how it looks:

```sql
ALTER TABLE component ADD SYSTEM VERSIONING;                    -- from now on, keep every old version
```

A few minutes later, somebody changes a price by mistake:

```sql
UPDATE component SET price = 999 WHERE component_id = 1;        -- the price was 1.00
```

Now the table shows the new price, but the old one is still in the history:

```sql
SELECT name, price FROM component WHERE component_id = 1;                                               -- 999.00, the price now
SELECT name, price, row_start, row_end FROM component FOR SYSTEM_TIME ALL WHERE component_id = 1;       -- both versions, 1.00 and 999.00
```

`row_start` and `row_end` tell you from when to when each version was the real one. You can also ask how the row looked at one moment. Use a time after you turned the history on, but before the mistake:

```sql
SELECT name, price FROM component FOR SYSTEM_TIME AS OF '2026-12-31 18:00:00' WHERE component_id = 1;   -- 1.00, the price at that time
```

A deleted row stays in the history too, so you can find it and add it again.

> **You still need backups.** The history only starts when you turn it on, and `DROP TABLE` deletes the history together with the table. `npm run db:reset` deletes it too.


## Your database is only yours

Every PC has its own `electro2077`. If you make an account on your PC, it doesn't show up on your friend's PC.

| You want to | Do this |
| :-- | :-- |
| start over with the sample data | `npm run db:reset` |
| give everybody new sample data | add it to the files in `db.init/` and push. The others pull, and run `npm run db:reset` |
| see the same data as a friend | open the website that runs on their PC: `http://<their IP>:4322`, on the same Wi-Fi |

### Copy the data to another PC

1. On the first PC, save the whole database into one file on the Desktop:

```powershell
& "C:\Program Files\MariaDB 12.3\bin\mariadb-dump.exe" -u root -p --result-file="$HOME\Desktop\electro2077.backup.sql" electro2077
```

2. Bring that file to the Desktop of the second PC. That PC needs steps 1 to 4 first.
3. On the second PC, load the file. This replaces what's in the tables there:

```powershell
cd $HOME\Desktop
& "C:\Program Files\MariaDB 12.3\bin\mariadb.exe" -u root -p electro2077 -e "source electro2077.backup.sql"
```

> **Never put that file into Git.** It has the emails, phone numbers and password hashes of everybody who made an account.


## When it doesn't work

| What you see | What's wrong | What to do |
| :-- | :-- | :-- |
| `ECONNREFUSED 127.0.0.1:3306` | MariaDB isn't running, or it uses another port | run `Get-Service MariaDB`. If it says `Stopped`, open PowerShell as administrator and run `Start-Service MariaDB` |
| `Access denied for user 'root'` | the password is wrong | fix `DB_PASSWORD` in `.env`, then restart `npm run dev` |
| `Unknown database 'electro2077'` | you skipped step 4 | run `npm run db:init` |
| `Get-Service` can't find `MariaDB` | the service has another name, or wasn't installed | run `Get-Service *maria*, *mysql*` to find it |


## New to the code? Read the files in this order

There are more than 100 files in this project, but almost every page works the same way. Follow one page from the browser to the database and back, and you know most of it:

```
browser  ==>  middleware.ts  ==>  a file in pages/  ==>  sql.queries/  ==>  .db.ts  ==>  MariaDB
              who are you?        makes the page         the SQL            sends it
```

Then the rows come back the same way, the page puts them into HTML, and the browser shows it.

Keep the website open while you read. At the bottom of most pages there's **SQL behind this page**. Open it, and you see the SQL that belongs to that page.

### Round 1. How does a page show up?

Open [localhost:4322](http://localhost:4322), then read these:

| | File | What to look for |
| :-- | :-- | :-- |
| 1 | [`pages/index.astro`](pages/index.astro) | This is the home page. The part between the two `---` runs on the server and gets the data. The part below it is the HTML. `<style>` is the CSS, skip it for now. |
| 2 | [`sql.queries/index.ts`](sql.queries/index.ts), then [`sql.queries/parts.ts`](sql.queries/parts.ts) | Almost all the SQL of the website is in this folder. `index.ts` explains how it works and lists the files. In `parts.ts`, press `Ctrl + F` and find `SQL_LOW_STOCK`. Below it is `G12_get_LowStock()`, which the home page calls. **Don't read the rest yet.** |
| 3 | [`schema.tables.components.sql`](../db.init/schema.tables.components.sql) | The tables for the parts. Read only `category` and `component` for now. The other tables are in the files next to it, and `schema.tables.sql` lists them. |
| 4 | [`sql.queries/.db.ts`](sql.queries/.db.ts) | The connection to MariaDB. You only need to know two functions: `G12_query()` runs one SQL command, and `G12_transaction()` runs a few of them together, so either all of them are saved or none. |
| 5 | [`components/Drawer.astro`](components/Drawer.astro) | A component is a piece of a page that we can use again and again. This one draws one category on the home page. |
| 6 | [`layouts/Base.astro`](layouts/Base.astro) | The header and footer around every page of the store. The page itself goes where it says `<slot />`. |
| 7 | [`pages/category/[id].astro`](pages/category/[id].astro) | The same idea again, but one file makes the page of every category. For `/category/3`, `id` is `3`. |

> **The name of the file is the URL.** `pages/cart.astro` is `/cart`, and `pages/staff/orders.astro` is `/staff/orders`. So if you want to know how a page works, you always know where to start.

### Round 2. How does the website know who you are?

Log in as `nusrat`, then read these:

| | File | What to look for |
| :-- | :-- | :-- |
| 8 | [`pages/login.astro`](pages/login.astro) | The same file shows the form and also gets what you typed. Look for `if (Astro.request.method === 'POST')`, that's the part that runs when you press the button. |
| 9 | [`lib/session.ts`](lib/session.ts) | `checkLogin()` checks the password. `logIn()` gives your browser a cookie, which is like a ticket that says who you are. |
| 10 | [`middleware.ts`](middleware.ts) | Runs before every page. It reads that cookie, and puts the user into `Astro.locals.actor`. |
| 11 | [`env.d.ts`](env.d.ts) | Tells TypeScript what `actor` is. The comment at the top explains `Astro.locals`. |

Now go back to `layouts/Base.astro` and search for `actor`. That's how the header knows your name, and why only staff see "Inventory".

### Round 3. How does the website save something?

Put a part in your cart and order it, then read these:

| | File | What to look for |
| :-- | :-- | :-- |
| 12 | [`pages/cart/add.ts`](pages/cart/add.ts) | It ends with `.ts`, so there's no HTML in it. The "Add" button in a list of parts sends the part here. |
| 13 | [`sql.queries/cart.ts`](sql.queries/cart.ts) | Find `function G12_addTo_Cart`. It checks the stock before it saves anything. |
| 14 | [`pages/cart.astro`](pages/cart.astro) | Shows the cart. The buttons for changing and removing parts come back to this same file, like in `login.astro`. |
| 15 | [`pages/cart/checkout.astro`](pages/cart/checkout.astro) | Asks for the address, courier and payment, and then calls `G12_place_Order()`. |
| 16 | [`sql.queries/checkout.ts`](sql.queries/checkout.ts) | Find `function G12_place_Order`. **This is the most important function in the project.** It saves the order, the payment and the shipment, takes the parts out of the stock and empties the cart, all in one transaction. |
| 17 | [`schema.tables.cart.orders.sql`](../db.init/schema.tables.cart.orders.sql) | Now read the tables that it writes to: `orders`, `order_item`, `transaction` and `shipment`. |

After this you can read any other page. Start from its file in `pages/`, and look up the functions that it imports.

### What you can skip at first

| Files | What it is |
| :-- | :-- |
| `pages.wip/` and `pages/wip.astro` | our own to-do page. The store doesn't need it |
| `pages/mysql.astro` and `sql.run/sql-*.ts` | the page where you type SQL, and the colours of the SQL on the pages |
| `pages.codeview/` and `pages/code/` | the page that shows our code |
| `styles/` and every `<style>` | only the look |
| `lib/format.ts`, `lib/forms.ts` | small helpers, for example `taka()` writes a price with ৳. Look one up when you see it |

### I want to change something. Where do I go?

| You want to | Go to |
| :-- | :-- |
| change the text or the HTML of a page | its file in `pages/` |
| change the header or footer | `layouts/Base.astro` |
| change which rows a page gets | the query in `sql.queries/`. `sql.queries/index.ts` says which file has what |
| add a column or a table | its `db.init/schema.tables.….sql` file, then `npm run db:reset`. That deletes everything you made on the site |
| change the sample data | the other files in `db.init/`, then `npm run db:reset` |
| change the colours of the store | `styles/global.css` |

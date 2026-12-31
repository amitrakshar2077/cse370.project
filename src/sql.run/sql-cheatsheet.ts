






/*
 * ┌───────────────────────────────────────────────────┐
 * │  SQL CHEAT SHEET: the queries below the editor    │
 * └───────────────────────────────────────────────────┘
 *
 * Click one on /mysql, and it goes into the editor. Add your own here, the page draws whatever is in SHEET.
 * They all run on our own tables. The ones that change something use part 1, or the small table `my_notes`.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type T_Query = {
    name: string;
    sql:  string;
};

export type T_Group = {
    title:   string;
    note:    string;            // one sentence below the title, or ''
    queries: T_Query[];
};




// ══════════════════════════════════════════════
// MARK: - Queries

export const SHEET: T_Group[] = [
    {
        title:   'Look around',
        note:    '',
        queries: [
            { name: 'All tables',                    sql: 'SHOW TABLES;' },
            { name: 'Columns of a table',            sql: 'DESCRIBE component;' },
            { name: 'The SQL that made a table',     sql: 'SHOW CREATE TABLE component;' },
            { name: 'All triggers',                  sql: 'SHOW TRIGGERS;' },
        ],
    },
    {
        title:   'Find rows',
        note:    '',
        queries: [
            { name: 'Most expensive parts',          sql: 'SELECT name, price\nFROM component\nORDER BY price DESC\nLIMIT 5;' },
            { name: 'Parts running out',             sql: 'SELECT name, stock_qty\nFROM component\nWHERE stock_qty < 20\nORDER BY stock_qty;' },
            { name: 'A word in the name',            sql: "SELECT name, price\nFROM component\nWHERE name LIKE '%sensor%';" },
            { name: 'Between two prices',            sql: 'SELECT name, price\nFROM component\nWHERE price BETWEEN 100 AND 500;' },
            { name: 'One of a list',                 sql: "SELECT order_id, status\nFROM orders\nWHERE status IN ('pending', 'delivered');" },
            { name: 'Empty cells',                   sql: 'SELECT category_id, name\nFROM category\nWHERE parent_id IS NULL;' },
        ],
    },
    {
        title:   'Count and group',
        note:    '',
        queries: [
            { name: 'How many',                      sql: 'SELECT COUNT(*) AS parts\nFROM component;' },
            { name: 'Lowest, average, highest',      sql: 'SELECT MIN(price), AVG(price), MAX(price)\nFROM component;' },
            { name: 'Orders per status',             sql: 'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status;' },
            { name: 'Only the big groups',           sql: 'SELECT category_id, COUNT(*) AS parts\nFROM component\nGROUP BY category_id\nHAVING parts >= 3;' },
        ],
    },
    {
        title:   'Join tables',
        note:    '',
        queries: [
            { name: 'Parts with their category',     sql: 'SELECT p.name, c.name AS category\nFROM component p\nJOIN category c ON c.category_id = p.category_id;' },
            { name: 'Parts per category',            sql: 'SELECT c.name AS category, COUNT(*) AS parts\nFROM component p\nJOIN category c ON c.category_id = p.category_id\nGROUP BY c.category_id\nORDER BY parts DESC;' },
            { name: 'Parts without a review',        sql: 'SELECT p.name\nFROM component p\nLEFT JOIN review r ON r.component_id = p.component_id\nWHERE r.component_id IS NULL;' },
            { name: 'Total of every order',          sql: 'SELECT o.order_id, o.status,\n       SUM(i.quantity * i.unit_price) AS total\nFROM orders o\nJOIN order_item i ON i.order_id = o.order_id\nGROUP BY o.order_id;' },
        ],
    },
    {
        title:   'Go further',
        note:    '',
        queries: [
            { name: 'Pricier than the average',      sql: 'SELECT name, price\nFROM component\nWHERE price > (SELECT AVG(price) FROM component);' },
            { name: 'If and else',                   sql: "SELECT name,\n       CASE\n           WHEN stock_qty = 0  THEN 'sold out'\n           WHEN stock_qty < 20 THEN 'low'\n           ELSE 'ok'\n       END AS stock\nFROM component;" },
            { name: 'Rank inside a category',        sql: 'SELECT category_id, name, price,\n       RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS place\nFROM component;' },
            { name: 'Category tree',                 sql: 'WITH RECURSIVE tree AS (\n    SELECT category_id, name, 1 AS level\n    FROM category\n    WHERE parent_id IS NULL\n    UNION ALL\n    SELECT c.category_id, c.name, t.level + 1\n    FROM category c\n    JOIN tree t ON t.category_id = c.parent_id\n)\nSELECT * FROM tree;' },
        ],
    },
    {
        title:   'Change rows',
        note:    'With “TRANSACTION - wrap” on, ROLLBACK brings everything back.',
        queries: [
            { name: 'Change a price',                sql: 'UPDATE component SET price = 999 WHERE component_id = 1;\nSELECT name, price FROM component WHERE component_id = 1;\n\n-- a trigger added this row by itself\nSELECT * FROM price_history WHERE component_id = 1 ORDER BY changed_at DESC LIMIT 1;' },
            { name: 'Add a row',                     sql: "INSERT INTO category (name, parent_id)\nVALUES ('My category', NULL);" },
            { name: 'Delete a row',                  sql: "DELETE FROM category\nWHERE name = 'My category';" },
            { name: 'Undo only the last part',       sql: 'UPDATE component SET stock_qty = 50 WHERE component_id = 1;\nSAVEPOINT here;\nUPDATE component SET stock_qty = 0 WHERE component_id = 1;\nROLLBACK TO here;\nSELECT stock_qty FROM component WHERE component_id = 1;    -- 50' },
        ],
    },
    {
        title:   'Change tables',
        note:    'Turn off “TRANSACTION - wrap” for these. They are saved right away, and there is no undo.',
        queries: [
            { name: 'Make a table',                  sql: 'CREATE TABLE my_notes (\n    note_id INT AUTO_INCREMENT PRIMARY KEY,\n    text    VARCHAR(200) NOT NULL\n);' },
            { name: 'Add a column',                  sql: 'ALTER TABLE my_notes ADD COLUMN is_done BOOLEAN NOT NULL DEFAULT FALSE;' },
            { name: 'Add an index',                  sql: 'CREATE INDEX idx_text ON my_notes (text);' },
            { name: 'Delete the table',              sql: 'DROP TABLE my_notes;' },
        ],
    },
];

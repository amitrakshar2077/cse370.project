






import type { T_Group }  from './sql-cheatsheet';






/*
 * ┌───────────────────────────────────────────────────┐
 * │  SAMPLE QUERIES: questions about our own shop     │
 * └───────────────────────────────────────────────────┘
 *
 * The cheat sheet shows how to write SQL. These here answer real questions, one group for each topic of the shop.
 * They only read, so nothing can break. Add your own here, /mysql draws whatever is in SAMPLES.
 *
 * SELECT starts the query, everything that belongs to it is 4 spaces to the right:
 *
 *      SELECT name, price
 *          FROM component
 *          WHERE price > 500;
 *
 * The page takes away the spaces in front of SELECT, see sql-clean.ts.
 */


// ══════════════════════════════════════════════
// MARK: - Queries

export const SAMPLES: T_Group[] = [
    {
        title:   'Parts',
        note:    '',
        queries: [
            {
                name: 'What else can I buy instead',
                sql:  `
                    SELECT p.name, o.name AS alternative_of
                        FROM component p
                        JOIN component o ON o.component_id = p.alternative_of;
                `,
            },
            {
                name: 'Most expensive part of each category',
                sql:  `
                    SELECT c.name AS category, p.name, p.price
                        FROM component p
                        JOIN category c ON c.category_id = p.category_id
                        WHERE p.price = (
                            SELECT MAX(price)
                                FROM component
                                WHERE category_id = p.category_id
                        );
                `,
            },
            {
                name: 'Pins of the NE555',
                sql:  `
                    SELECT n.pin_no, n.label, n.\`function\`
                        FROM pin n
                        JOIN component p ON p.component_id = n.component_id
                        WHERE p.name LIKE 'NE555%'
                        ORDER BY n.pin_no;
                `,
            },
            {
                name: 'Every price change',
                sql:  `
                    SELECT p.name, h.changed_at, h.old_price, h.new_price,
                           h.new_price - h.old_price AS difference
                        FROM price_history h
                        JOIN component p ON p.component_id = h.component_id
                        ORDER BY h.changed_at DESC;
                `,
            },
        ],
    },
    {
        title:   'Kinds of parts',
        note:    'Every part has one row in component, and one in the table of its kind.',
        queries: [
            {
                name: 'Resistors, smallest first',
                sql:  `
                    SELECT p.name, r.resistance, r.tolerance
                        FROM resistor r
                        JOIN component p ON p.component_id = r.component_id
                        ORDER BY r.resistance;
                `,
            },
            {
                name: 'Fastest microcontrollers',
                sql:  `
                    SELECT p.name, m.architecture, m.clock_mhz, p.price
                        FROM microcontroller m
                        JOIN component p ON p.component_id = m.component_id
                        ORDER BY m.clock_mhz DESC;
                `,
            },
            {
                name: 'What the sensors measure',
                sql:  `
                    SELECT p.name, s.sensor_type, s.op_voltage
                        FROM sensor s
                        JOIN component p ON p.component_id = s.component_id;
                `,
            },
            {
                name: 'How many of each kind',
                sql:  `
                    SELECT 'resistor' AS kind, COUNT(*) AS parts FROM resistor
                        UNION ALL SELECT 'capacitor',       COUNT(*) FROM capacitor
                        UNION ALL SELECT 'ic',              COUNT(*) FROM ic
                        UNION ALL SELECT 'microcontroller', COUNT(*) FROM microcontroller
                        UNION ALL SELECT 'sensor',          COUNT(*) FROM sensor
                        UNION ALL SELECT 'module',          COUNT(*) FROM module;
                `,
            },
        ],
    },
    {
        title:   'Stock and suppliers',
        note:    '',
        queries: [
            {
                name: 'Low on stock, and who to call',
                sql:  `
                    SELECT p.name, p.stock_qty, c.name AS supplier, s.phone
                        FROM component p
                        JOIN supplier_component sc ON sc.available_component = p.component_id
                        JOIN supplier s ON s.supplier_id = sc.supplier_id
                        JOIN company c ON c.company_id = s.supplier_id
                        WHERE p.stock_qty < 30
                        ORDER BY p.stock_qty;
                `,
            },
            {
                name: 'What the whole stock is worth',
                sql:  `
                    SELECT SUM(stock_qty) AS pieces, SUM(stock_qty * price) AS worth
                        FROM component;
                `,
            },
            {
                name: 'Last restocks',
                sql:  `
                    SELECT r.restock_date, p.name, r.quantity,
                           c.name AS supplier, u.first_name AS staff
                        FROM restock r
                        JOIN component p ON p.component_id = r.component_id
                        JOIN company c ON c.company_id = r.supplier_id
                        JOIN users u ON u.user_id = r.staff_id
                        ORDER BY r.restock_date DESC;
                `,
            },
            {
                name: 'Brands of each supplier',
                sql:  `
                    SELECT c.name, GROUP_CONCAT(b.name SEPARATOR ', ') AS brands
                        FROM supplier_brand sb
                        JOIN company c ON c.company_id = sb.supplier_id
                        JOIN company b ON b.company_id = sb.brand_id
                        GROUP BY c.company_id;
                `,
            },
        ],
    },
    {
        title:   'Companies',
        note:    'Brands, manufacturers and suppliers are all companies, and one company can be more than one of them.',
        queries: [
            {
                name: 'Which company is what',
                sql:  `
                    SELECT c.name,
                           b.company_id  IS NOT NULL AS is_brand,
                           m.company_id  IS NOT NULL AS is_manufacturer,
                           s.supplier_id IS NOT NULL AS is_supplier
                        FROM company c
                        LEFT JOIN brand        b ON b.company_id  = c.company_id
                        LEFT JOIN manufacturer m ON m.company_id  = c.company_id
                        LEFT JOIN supplier     s ON s.supplier_id = c.company_id
                        ORDER BY c.name;
                `,
            },
            {
                name: 'Brand and manufacturer of each part',
                sql:  `
                    SELECT p.name, b.name AS brand, m.name AS manufacturer
                        FROM component p
                        LEFT JOIN company b ON b.company_id = p.brand_id
                        LEFT JOIN company m ON m.company_id = p.manufacturer_id
                        ORDER BY b.name IS NULL, b.name, p.name;
                `,
            },
        ],
    },
    {
        title:   'People',
        note:    '',
        queries: [
            {
                name: 'Who is what',
                sql:  `
                    SELECT u.user_id, u.first_name, u.username,
                           c.user_id IS NOT NULL AS is_customer,
                           s.user_id IS NOT NULL AS is_staff,
                           e.user_id IS NOT NULL AS is_educator
                        FROM users u
                        LEFT JOIN customer c ON c.user_id = u.user_id
                        LEFT JOIN staff    s ON s.user_id = u.user_id
                        LEFT JOIN educator e ON e.user_id = u.user_id;
                `,
            },
            {
                name: 'Customers per district',
                sql:  `
                    SELECT district, COUNT(*) AS customers
                        FROM customer
                        GROUP BY district
                        ORDER BY customers DESC;
                `,
            },
            {
                name: 'Most reward points',
                sql:  `
                    SELECT u.first_name, c.reward_points
                        FROM customer c
                        JOIN users u ON u.user_id = c.user_id
                        ORDER BY c.reward_points DESC;
                `,
            },
            {
                name: 'Customers who never ordered',
                sql:  `
                    SELECT u.first_name, u.email
                        FROM customer c
                        JOIN users u ON u.user_id = c.user_id
                        WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.user_id);
                `,
            },
        ],
    },
    {
        title:   'Carts and orders',
        note:    '',
        queries: [
            {
                name: 'What is in the carts now',
                sql:  `
                    SELECT u.first_name, p.name, i.quantity,
                           i.quantity * p.price AS cost
                        FROM cart_item i
                        JOIN cart c ON c.cart_id = i.cart_id
                        JOIN users u ON u.user_id = c.customer_id
                        JOIN component p ON p.component_id = i.component_id;
                `,
            },
            {
                name: 'What is in order 1',
                sql:  `
                    SELECT p.name, i.quantity, i.unit_price,
                           i.quantity * i.unit_price AS cost
                        FROM order_item i
                        JOIN component p ON p.component_id = i.component_id
                        WHERE i.order_id = 1;
                `,
            },
            {
                name: 'Best sellers',
                sql:  `
                    SELECT p.name, SUM(i.quantity) AS sold
                        FROM order_item i
                        JOIN orders o ON o.order_id = i.order_id
                        JOIN component p ON p.component_id = i.component_id
                        WHERE o.status <> 'cancelled'
                        GROUP BY p.component_id
                        ORDER BY sold DESC
                        LIMIT 5;
                `,
            },
            {
                name: 'Orders still on their way',
                sql:  `
                    SELECT o.order_id, o.order_date, o.status, s.courier, s.tracking_no
                        FROM orders o
                        JOIN shipment s ON s.order_id = o.order_id
                        WHERE o.status IN ('pending', 'shipped');
                `,
            },
        ],
    },
    {
        title:   'Money',
        note:    '',
        queries: [
            {
                name: 'Paid orders per month',
                sql:  `
                    SELECT DATE_FORMAT(o.order_date, '%Y-%m') AS month,
                           COUNT(*) AS orders, SUM(t.amount) AS money
                        FROM orders o
                        JOIN transaction t ON t.order_id = o.order_id
                        WHERE o.status <> 'cancelled' AND t.paid_at IS NOT NULL
                        GROUP BY month
                        ORDER BY month;
                `,
            },
            {
                name: 'How people pay',
                sql:  `
                    SELECT method, COUNT(*) AS orders, SUM(amount) AS money
                        FROM transaction
                        GROUP BY method
                        ORDER BY orders DESC;
                `,
            },
            {
                name: 'Vouchers that still work',
                sql:  `
                    SELECT code, discount, expiry,
                           DATEDIFF(expiry, CURDATE()) AS days_left
                        FROM voucher
                        WHERE expiry >= CURDATE();
                `,
            },
            {
                name: 'Money in every wallet',
                sql:  `
                    SELECT u.first_name, COALESCE(SUM(w.amount), 0) AS balance
                        FROM customer c
                        JOIN users u ON u.user_id = c.user_id
                        LEFT JOIN wallet_entry w ON w.customer_id = c.user_id
                        GROUP BY c.user_id;
                `,
            },
        ],
    },
    {
        title:   'Reviews',
        note:    '',
        queries: [
            {
                name: 'Best rated parts',
                sql:  `
                    SELECT p.name, AVG(r.rating) AS stars, COUNT(*) AS reviews
                        FROM review r
                        JOIN component p ON p.component_id = r.component_id
                        GROUP BY p.component_id
                        ORDER BY stars DESC, reviews DESC;
                `,
            },
            {
                name: 'Who wrote what',
                sql:  `
                    SELECT u.first_name, p.name, r.rating, r.comment
                        FROM review r
                        JOIN users u ON u.user_id = r.customer_id
                        JOIN component p ON p.component_id = r.component_id;
                `,
            },
            {
                name: 'How many of each rating',
                sql:  `
                    SELECT rating, COUNT(*) AS reviews
                        FROM review
                        GROUP BY rating
                        ORDER BY rating DESC;
                `,
            },
        ],
    },
    {
        title:   'Projects',
        note:    '',
        queries: [
            {
                name: 'Cost of the parts',
                sql:  `
                    SELECT j.title, j.difficulty, SUM(q.quantity * p.price) AS cost
                        FROM project j
                        JOIN requires q ON q.project_id = j.project_id
                        JOIN component p ON p.component_id = q.component_id
                        GROUP BY j.project_id
                        ORDER BY cost;
                `,
            },
            {
                name: 'How many can we build',
                sql:  `
                    SELECT j.title, MIN(FLOOR(p.stock_qty / q.quantity)) AS builds
                        FROM project j
                        JOIN requires q ON q.project_id = j.project_id
                        JOIN component p ON p.component_id = q.component_id
                        GROUP BY j.project_id;
                `,
            },
            {
                name: 'Steps of project 1',
                sql:  `
                    SELECT step_no, step
                        FROM project_step
                        WHERE project_id = 1
                        ORDER BY step_no;
                `,
            },
            {
                name: 'Projects based on another',
                sql:  `
                    SELECT j.title, b.title AS based_on
                        FROM project j
                        JOIN project b ON b.project_id = j.based_on;
                `,
            },
        ],
    },
    {
        title:   'Tutorials',
        note:    '',
        queries: [
            {
                name: 'Tutorials and who wrote them',
                sql:  `
                    SELECT t.title, u.first_name AS educator, e.expertise
                        FROM tutorial t
                        JOIN educator e ON e.user_id = t.educator_id
                        JOIN users u ON u.user_id = e.user_id;
                `,
            },
            {
                name: 'Parts for tutorial 1',
                sql:  `
                    SELECT p.name, n.quantity, n.quantity * p.price AS cost
                        FROM tutorial_components n
                        JOIN component p ON p.component_id = n.component_id
                        WHERE n.tutorial_id = 1;
                `,
            },
            {
                name: 'Parts that tutorials use most',
                sql:  `
                    SELECT p.name, COUNT(*) AS tutorials
                        FROM tutorial_components n
                        JOIN component p ON p.component_id = n.component_id
                        GROUP BY p.component_id
                        ORDER BY tutorials DESC
                        LIMIT 5;
                `,
            },
            {
                name: 'Projects each one shows',
                sql:  `
                    SELECT t.title, GROUP_CONCAT(j.title SEPARATOR ', ') AS projects
                        FROM tutorial t
                        JOIN tutorial_featured_in f ON f.tutorial_id = t.tutorial_id
                        JOIN project j ON j.project_id = f.project_id
                        GROUP BY t.tutorial_id;
                `,
            },
        ],
    },
];

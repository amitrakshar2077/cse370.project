-- Electro2077 · phase 2 sample data: users, suppliers, restocks, reviews, orders.
-- The passwords here are placeholders that never match, because this file is public (/code, GitHub).
-- scripts/db-reset.mjs replaces them with the hash of DEMO_PASSWORD from .env (see README).
USE electro2077;

INSERT INTO users (user_id, first_name, last_name, username, email, password, joined_at) VALUES
  (1, 'Nusrat',   'Jahan',     'nusrat',   'nusrat.jahan@example.com',     'demo-account-no-login', '2026-03-14 10:20:00'),
  (2, 'Tanvir',   'Ahmed',     'tanvir',   'tanvir.ahmed@example.com',     'demo-account-no-login', '2026-05-02 16:05:00'),
  (3, 'Mahmudul', 'Hasan',     'mahmudul', 'mahmudul.hasan@example.com',   'demo-account-no-login', '2026-08-19 09:40:00'),
  (4, 'Rafi',     'Chowdhury', 'rafi',     'rafi.chowdhury@example.com',   'demo-account-no-login', '2026-01-10 09:00:00'),
  (5, 'Sadia',    'Islam',     'sadia',    'sadia.islam@example.com',      'demo-account-no-login', '2026-01-10 09:05:00');

-- Overlapping specialization: Sadia is both staff and a customer.
INSERT INTO customer (user_id, reward_points, street, area, district) VALUES
  (1, 120, '12 Green Road',  'Dhanmondi', 'Dhaka'),
  (2, 45,  '7 Station Road', 'Agrabad',   'Chattogram'),
  (3, 0,   NULL,             NULL,        NULL),
  (5, 10,  '3 Lake Drive',   'Uttara',    'Dhaka');

INSERT INTO staff (user_id, role) VALUES
  (4, 'Store manager'),
  (5, 'Inventory clerk');

INSERT INTO supplier (supplier_id, name, phone) VALUES
  (1, 'Rahim Electronics',        '+8801711000101'),
  (2, 'Nilkhet Parts Hub',        '+8801811000202'),
  (3, 'Shenzhen Direct Trading',  '+8675500000303');

INSERT INTO supplier_brand (supplier_id, brand) VALUES
  (1, 'Arduino'), (1, 'Texas Instruments'), (1, 'STMicroelectronics'),
  (2, 'Yageo'), (2, 'Vishay'),
  (3, 'Espressif'), (3, 'Raspberry Pi'), (3, 'AOSONG');

INSERT INTO supplier_component (supplier_id, available_component) VALUES
  (1, 9), (1, 10), (1, 11), (1, 12), (1, 13), (1, 14), (1, 15), (1, 16), (1, 20),
  (2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 6), (2, 7), (2, 8),
  (3, 16), (3, 17), (3, 18), (3, 19), (3, 21), (3, 22), (3, 23), (3, 24), (3, 25),
  (3, 26), (3, 27), (3, 28), (3, 29), (3, 30), (3, 31), (3, 32);

-- Past deliveries. component.stock_qty in components.sql is already the current stock,
-- so these rows are history only.
INSERT INTO restock (component_id, supplier_id, restock_date, staff_id, quantity) VALUES
  (15, 1, '2026-10-05 11:00:00', 4, 50),
  (17, 3, '2026-10-12 14:30:00', 4, 60),
  (26, 3, '2026-11-02 10:15:00', 5, 20),
  (28, 3, '2026-11-18 09:50:00', 5, 40),
  (1,  2, '2026-11-25 12:00:00', 4, 2000),
  (9,  1, '2026-12-03 15:20:00', 5, 300),
  (21, 3, '2026-12-10 13:00:00', 4, 100);

INSERT INTO review (customer_id, component_id, rating, comment) VALUES
  (1, 17, 5, 'Flashed it over USB in minutes and the Wi-Fi range is good.'),
  (2, 17, 4, 'Works well. The pin labels are tiny, so keep the pinout open next to you.'),
  (1, 15, 4, 'Clone board that behaves like the original. Headers came soldered straight.'),
  (3, 15, 3, 'Fine for learning, but I had to install a driver before my PC saw it.'),
  (2, 24, 5, 'Accurate enough for a distance meter. Needs a full 5 V.'),
  (3, 21, 4, 'Slower than the DHT11, but the readings are much steadier.'),
  (1, 9,  5, 'Classic NE555, exactly as described.'),
  (2, 26, 3, 'Works once the I²C pull-up resistors are fitted. The listing could mention that.');

-- Past orders. Like the restocks above they are history only: component.stock_qty is already current.
-- unit_price is what the part cost on that date (see price_history in data.sql), not what it costs now.
INSERT INTO orders (order_id, order_date, status, ship_to, customer_id) VALUES
  (1, '2026-05-20 18:10:00', 'delivered', '7 Station Road, Agrabad, Chattogram', 2),
  (2, '2026-09-12 11:25:00', 'delivered', '12 Green Road, Dhanmondi, Dhaka',     1),
  (3, '2026-10-15 20:40:00', 'delivered', '12 Green Road, Dhanmondi, Dhaka',     1),
  (4, '2026-11-06 13:05:00', 'cancelled', '7 Station Road, Agrabad, Chattogram', 2),
  (5, '2026-12-22 16:30:00', 'shipped',   '3 Lake Drive, Uttara, Dhaka',         5),
  (6, '2026-12-28 09:15:00', 'pending',   '12 Green Road, Dhanmondi, Dhaka',     1);

INSERT INTO order_item (order_id, component_id, quantity, unit_price) VALUES
  (1, 17, 2,  600.00),
  (1, 24, 1,  120.00),
  (2, 17, 1,  680.00),
  (2, 21, 2,  380.00),
  (2, 1,  20, 1.00),
  (3, 15, 1,  1150.00),
  (3, 9,  5,  12.00),
  (4, 26, 1,  220.00),
  (5, 18, 1,  420.00),
  (5, 2,  10, 1.00),
  (6, 17, 1,  650.00),
  (6, 24, 2,  120.00);

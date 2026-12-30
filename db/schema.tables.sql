-- Electro2077 · phase 1 schema: categories and components
-- Source: "Relational Schema (8A)" page of 370 - 26fa - Section12 - EER + Schema.drawio
-- Runs on MySQL 8+ and MariaDB 10.5+.

DROP DATABASE IF EXISTS electro2077;
CREATE DATABASE electro2077 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE electro2077;

-- CATEGORY (recursive: subcategory_of, 1:n)
CREATE TABLE category (
  category_id INT          NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,
  parent_id   INT          NULL,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_category_name_parent (name, parent_id),
  CONSTRAINT fk_category_parent FOREIGN KEY (parent_id)
    REFERENCES category (category_id) ON DELETE RESTRICT
);

-- COMPONENT (belongs to one CATEGORY; alternative_of is a recursive 1:n)
CREATE TABLE component (
  component_id   INT            NOT NULL AUTO_INCREMENT,
  name           VARCHAR(120)   NOT NULL,
  price          DECIMAL(10,2)  NOT NULL,
  stock_qty      INT            NOT NULL DEFAULT 0,
  description    TEXT           NULL,
  package        VARCHAR(40)    NULL,
  datasheet      VARCHAR(255)   NULL,
  category_id    INT            NOT NULL,
  alternative_of INT            NULL,
  PRIMARY KEY (component_id),
  CONSTRAINT chk_component_price CHECK (price >= 0),
  CONSTRAINT chk_component_stock CHECK (stock_qty >= 0),
  CONSTRAINT fk_component_category FOREIGN KEY (category_id)
    REFERENCES category (category_id) ON DELETE RESTRICT,
  CONSTRAINT fk_component_alternative FOREIGN KEY (alternative_of)
    REFERENCES component (component_id) ON DELETE SET NULL
);

-- COMPONENT_IMAGE (multivalued attribute)
CREATE TABLE component_image (
  component_id INT          NOT NULL,
  image        VARCHAR(255) NOT NULL,
  PRIMARY KEY (component_id, image),
  CONSTRAINT fk_image_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- Specialization of COMPONENT: disjoint, total.
-- Each component has exactly one row in exactly one of the six tables below.
CREATE TABLE resistor (
  component_id INT            NOT NULL,
  resistance   DECIMAL(12,2)  NOT NULL,   -- ohms
  tolerance    DECIMAL(4,2)   NOT NULL,   -- percent
  PRIMARY KEY (component_id),
  CONSTRAINT fk_resistor_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE capacitor (
  component_id INT            NOT NULL,
  capacitance  DECIMAL(14,6)  NOT NULL,   -- microfarads
  voltage      DECIMAL(6,1)   NOT NULL,   -- volts (rated)
  PRIMARY KEY (component_id),
  CONSTRAINT fk_capacitor_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE ic (
  component_id INT          NOT NULL,
  pin_count    INT          NOT NULL,
  ic_family    VARCHAR(40)  NOT NULL,
  PRIMARY KEY (component_id),
  CONSTRAINT fk_ic_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE microcontroller (
  component_id INT           NOT NULL,
  architecture VARCHAR(40)   NOT NULL,
  clock_mhz    DECIMAL(7,2)  NOT NULL,
  PRIMARY KEY (component_id),
  CONSTRAINT fk_mcu_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE sensor (
  component_id INT          NOT NULL,
  sensor_type  VARCHAR(60)  NOT NULL,
  op_voltage   VARCHAR(20)  NOT NULL,     -- e.g. "3.3–5 V"
  PRIMARY KEY (component_id),
  CONSTRAINT fk_sensor_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE module (
  component_id  INT          NOT NULL,
  interface     VARCHAR(40)  NOT NULL,
  input_voltage VARCHAR(20)  NOT NULL,
  PRIMARY KEY (component_id),
  CONSTRAINT fk_module_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- PIN (weak entity owned by COMPONENT)
CREATE TABLE pin (
  component_id INT           NOT NULL,
  pin_no       INT           NOT NULL,
  label        VARCHAR(20)   NOT NULL,
  `function`   VARCHAR(120)  NOT NULL,
  PRIMARY KEY (component_id, pin_no),
  CONSTRAINT fk_pin_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- PRICE_HISTORY (weak entity, identifying relationship price_log)
CREATE TABLE price_history (
  component_id INT            NOT NULL,
  changed_at   DATETIME       NOT NULL,
  old_price    DECIMAL(10,2)  NOT NULL,
  new_price    DECIMAL(10,2)  NOT NULL,
  PRIMARY KEY (component_id, changed_at),
  CONSTRAINT fk_price_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- Every price change on COMPONENT is logged automatically.
CREATE TRIGGER trg_component_price_log
AFTER UPDATE ON component
FOR EACH ROW
  INSERT INTO price_history (component_id, changed_at, old_price, new_price)
  SELECT NEW.component_id, NOW(), OLD.price, NEW.price
  FROM DUAL
  WHERE OLD.price <> NEW.price;


-- ---------------------------------------------------------------------------
-- Phase 2: people, suppliers, restocks, reviews
-- ---------------------------------------------------------------------------

-- USER (renamed users: USER is a reserved word)
CREATE TABLE users (
  user_id    INT           NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(50)   NOT NULL,
  last_name  VARCHAR(50)   NULL,
  username   VARCHAR(30)   NOT NULL,   -- not in the ER diagram; log in with this or the email
  email      VARCHAR(100)  NOT NULL,
  password   VARCHAR(255)  NOT NULL,   -- a scrypt hash, see src/lib/password.ts
  joined_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
);

-- USER_PHONE: USER's multivalued attribute PHONE. Saved as + and digits, so one number is always written one way.
CREATE TABLE user_phone (
  user_id INT          NOT NULL,
  phone   VARCHAR(16)  NOT NULL,
  PRIMARY KEY (user_id, phone),
  CONSTRAINT chk_user_phone CHECK (phone REGEXP '^[+][0-9]{8,15}$'),
  CONSTRAINT fk_phone_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

-- Specialization of USER (overlapping: one user can be a customer, staff and an educator).
CREATE TABLE customer (
  user_id       INT           NOT NULL,
  reward_points INT           NOT NULL DEFAULT 0,
  street        VARCHAR(100)  NULL,
  area          VARCHAR(60)   NULL,
  district      VARCHAR(60)   NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT chk_customer_points CHECK (reward_points >= 0),
  CONSTRAINT fk_customer_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE staff (
  user_id INT          NOT NULL,
  role    VARCHAR(40)  NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_staff_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE educator (
  user_id   INT           NOT NULL,
  bio       VARCHAR(500)  NULL,
  expertise VARCHAR(100)  NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_educator_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

-- USER_SESSION: who is logged in on which browser. Needed by the site, not part of the ER diagram.
-- token_hash is the SHA-256 of the random token in the browser's cookie.
CREATE TABLE user_session (
  token_hash CHAR(64)  NOT NULL,
  user_id    INT       NOT NULL,
  expires_at DATETIME  NOT NULL,
  PRIMARY KEY (token_hash),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

-- SUPPLIER and its multivalued attribute BRAND
CREATE TABLE supplier (
  supplier_id INT           NOT NULL AUTO_INCREMENT,
  name        VARCHAR(100)  NOT NULL,
  phone       VARCHAR(25)   NOT NULL,
  PRIMARY KEY (supplier_id)
);

CREATE TABLE supplier_brand (
  supplier_id INT          NOT NULL,
  brand       VARCHAR(60)  NOT NULL,
  PRIMARY KEY (supplier_id, brand),
  CONSTRAINT fk_brand_supplier FOREIGN KEY (supplier_id)
    REFERENCES supplier (supplier_id) ON DELETE CASCADE
);

-- SUPPLIER can supply COMPONENT (m:n)
CREATE TABLE supplier_component (
  supplier_id         INT  NOT NULL,
  available_component INT  NOT NULL,
  PRIMARY KEY (supplier_id, available_component),
  CONSTRAINT fk_sc_supplier FOREIGN KEY (supplier_id)
    REFERENCES supplier (supplier_id) ON DELETE CASCADE,
  CONSTRAINT fk_sc_component FOREIGN KEY (available_component)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- RESTOCK: STAFF logs that a SUPPLIER delivered a COMPONENT.
-- The site adds quantity to component.stock_qty in the same transaction.
CREATE TABLE restock (
  component_id INT       NOT NULL,
  supplier_id  INT       NOT NULL,
  restock_date DATETIME  NOT NULL,
  staff_id     INT       NOT NULL,
  quantity     INT       NOT NULL,
  PRIMARY KEY (component_id, supplier_id, restock_date),
  CONSTRAINT chk_restock_quantity CHECK (quantity > 0),
  CONSTRAINT fk_restock_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE,
  CONSTRAINT fk_restock_supplier FOREIGN KEY (supplier_id)
    REFERENCES supplier (supplier_id) ON DELETE RESTRICT,
  CONSTRAINT fk_restock_staff FOREIGN KEY (staff_id)
    REFERENCES staff (user_id) ON DELETE RESTRICT
);

-- REVIEW: a CUSTOMER rates and comments on a COMPONENT, once per pair
CREATE TABLE review (
  customer_id  INT           NOT NULL,
  component_id INT           NOT NULL,
  rating       TINYINT       NOT NULL,
  comment      VARCHAR(500)  NULL,
  PRIMARY KEY (customer_id, component_id),
  CONSTRAINT chk_review_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_review_customer FOREIGN KEY (customer_id)
    REFERENCES customer (user_id) ON DELETE CASCADE,
  CONSTRAINT fk_review_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- CART: a CUSTOMER has one cart (1:1, so customer_id is unique), made when they first add a part
CREATE TABLE cart (
  cart_id     INT       NOT NULL AUTO_INCREMENT,
  created_at  DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer_id INT       NOT NULL,
  PRIMARY KEY (cart_id),
  UNIQUE KEY uq_cart_customer (customer_id),
  CONSTRAINT fk_cart_customer FOREIGN KEY (customer_id)
    REFERENCES customer (user_id) ON DELETE CASCADE
);

-- CART_ITEM: COMPONENT added to CART (m:n, with a quantity)
CREATE TABLE cart_item (
  cart_id      INT  NOT NULL,
  component_id INT  NOT NULL,
  quantity     INT  NOT NULL,
  PRIMARY KEY (cart_id, component_id),
  CONSTRAINT chk_cart_item_quantity CHECK (quantity > 0),
  CONSTRAINT fk_cart_item_cart FOREIGN KEY (cart_id)
    REFERENCES cart (cart_id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_item_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- VOUCHER: a discount code, in capitals. It works up to and including its expiry day.
CREATE TABLE voucher (
  code     VARCHAR(30)   NOT NULL,
  discount DECIMAL(5,2)  NOT NULL,   -- percent off the order
  expiry   DATE          NOT NULL,
  PRIMARY KEY (code),
  CONSTRAINT chk_voucher_discount CHECK (discount > 0 AND discount <= 100)
);

-- ORDER (renamed orders: ORDER is a reserved word). A CUSTOMER places many.
-- order_total is derived in the ER diagram, so it is worked out from ORDER_ITEM, not stored.
CREATE TABLE orders (
  order_id     INT           NOT NULL AUTO_INCREMENT,
  order_date   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status       VARCHAR(20)   NOT NULL DEFAULT 'pending',
  ship_to      VARCHAR(255)  NOT NULL,   -- the address at that time; moving house doesn't change old orders
  customer_id  INT           NOT NULL,
  voucher_code VARCHAR(30)   NULL,
  PRIMARY KEY (order_id),
  CONSTRAINT chk_orders_status CHECK (status IN ('pending', 'shipped', 'delivered', 'cancelled')),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id)
    REFERENCES customer (user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_orders_voucher FOREIGN KEY (voucher_code)
    REFERENCES voucher (code) ON DELETE RESTRICT
);

-- ORDER_ITEM: ORDER contains COMPONENT (m:n). unit_price is the price on the day of the order.
CREATE TABLE order_item (
  order_id     INT            NOT NULL,
  component_id INT            NOT NULL,
  quantity     INT            NOT NULL,
  unit_price   DECIMAL(10,2)  NOT NULL,
  PRIMARY KEY (order_id, component_id),
  CONSTRAINT chk_order_item_quantity CHECK (quantity > 0),
  CONSTRAINT chk_order_item_price CHECK (unit_price >= 0),
  CONSTRAINT fk_order_item_order FOREIGN KEY (order_id)
    REFERENCES orders (order_id) ON DELETE CASCADE,
  CONSTRAINT fk_order_item_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE RESTRICT
);

-- TRANSACTION: how an ORDER is paid (1:1, so order_id is unique). amount is what was charged that day.
-- Cash on delivery has no paid_at until the customer pays.
CREATE TABLE transaction (
  txn_id   INT            NOT NULL AUTO_INCREMENT,
  method   VARCHAR(10)    NOT NULL,
  amount   DECIMAL(12,2)  NOT NULL,
  paid_at  DATETIME       NULL,
  order_id INT            NOT NULL,
  PRIMARY KEY (txn_id),
  UNIQUE KEY uq_transaction_order (order_id),
  CONSTRAINT chk_transaction_method CHECK (method IN ('bkash', 'nagad', 'card', 'cash', 'wallet')),
  CONSTRAINT chk_transaction_amount CHECK (amount >= 0),
  CONSTRAINT chk_transaction_paid CHECK (method = 'cash' OR paid_at IS NOT NULL),
  CONSTRAINT fk_transaction_order FOREIGN KEY (order_id)
    REFERENCES orders (order_id) ON DELETE RESTRICT
);

-- SHIPMENT: how an ORDER is sent (1:1, so order_id is unique). Made at checkout, when the customer picks
-- a courier and agrees to the charge. How far it is on its way is orders.status.
CREATE TABLE shipment (
  tracking_no     VARCHAR(20)    NOT NULL,   -- random, so nobody can guess another order's number
  courier         VARCHAR(40)    NOT NULL,
  delivery_charge DECIMAL(10,2)  NOT NULL,
  order_id        INT            NOT NULL,
  PRIMARY KEY (tracking_no),
  UNIQUE KEY uq_shipment_order (order_id),
  CONSTRAINT chk_shipment_charge CHECK (delivery_charge >= 0),
  CONSTRAINT fk_shipment_order FOREIGN KEY (order_id)
    REFERENCES orders (order_id) ON DELETE RESTRICT
);

-- WALLET_ENTRY: money going in (+) and out (-) of a CUSTOMER's wallet. Not in the ER diagram.
-- The balance is the sum of the amounts, so it is worked out, not stored.
-- source is how the money came in (bkash, nagad, card, or points turned into money),
-- the order it paid for, or the order it was refunded for.
CREATE TABLE wallet_entry (
  entry_id    INT            NOT NULL AUTO_INCREMENT,
  customer_id INT            NOT NULL,
  amount      DECIMAL(12,2)  NOT NULL,
  source      VARCHAR(10)    NOT NULL,
  created_at  DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  order_id    INT            NULL,
  PRIMARY KEY (entry_id),
  UNIQUE KEY uq_wallet_order_source (order_id, source),   -- paid once, refunded once
  CONSTRAINT chk_wallet_source CHECK (source IN ('bkash', 'nagad', 'card', 'points', 'order', 'refund')),
  CONSTRAINT chk_wallet_amount CHECK ((source = 'order' AND amount < 0 AND order_id IS NOT NULL)
                                   OR (source = 'refund' AND amount > 0 AND order_id IS NOT NULL)
                                   OR (source NOT IN ('order', 'refund') AND amount > 0 AND order_id IS NULL)),
  CONSTRAINT fk_wallet_customer FOREIGN KEY (customer_id)
    REFERENCES customer (user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_wallet_order FOREIGN KEY (order_id)
    REFERENCES orders (order_id) ON DELETE RESTRICT
);

-- TICKET: a CUSTOMER asks for something and STAFF answer. Not in the ER diagram.
-- A refund ticket is about one delivered ORDER (one per order, so order_id is unique); a help ticket is just a message.
CREATE TABLE ticket (
  ticket_id   INT           NOT NULL AUTO_INCREMENT,
  kind        VARCHAR(10)   NOT NULL,
  message     VARCHAR(500)  NOT NULL,
  status      VARCHAR(10)   NOT NULL DEFAULT 'open',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer_id INT           NOT NULL,
  order_id    INT           NULL,
  reply       VARCHAR(500)  NULL,
  closed_at   DATETIME      NULL,
  staff_id    INT           NULL,
  PRIMARY KEY (ticket_id),
  UNIQUE KEY uq_ticket_order (order_id),
  CONSTRAINT chk_ticket_kind CHECK ((kind = 'refund' AND order_id IS NOT NULL AND status IN ('open', 'approved', 'rejected'))
                                 OR (kind = 'help' AND order_id IS NULL AND status IN ('open', 'answered'))),
  CONSTRAINT chk_ticket_closed CHECK ((status = 'open' AND closed_at IS NULL AND staff_id IS NULL)
                                   OR (status <> 'open' AND closed_at IS NOT NULL AND staff_id IS NOT NULL)),
  CONSTRAINT fk_ticket_customer FOREIGN KEY (customer_id)
    REFERENCES customer (user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ticket_order FOREIGN KEY (order_id)
    REFERENCES orders (order_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ticket_staff FOREIGN KEY (staff_id)
    REFERENCES staff (user_id) ON DELETE RESTRICT
);

-- TUTORIAL: written by one EDUCATOR, who writes many.
CREATE TABLE tutorial (
  tutorial_id INT           NOT NULL AUTO_INCREMENT,
  title       VARCHAR(120)  NOT NULL,
  content     TEXT          NOT NULL,
  video_url   VARCHAR(255)  NULL,
  educator_id INT           NOT NULL,
  PRIMARY KEY (tutorial_id),
  CONSTRAINT chk_tutorial_video CHECK (video_url REGEXP '^https?://'),
  CONSTRAINT fk_tutorial_educator FOREIGN KEY (educator_id)
    REFERENCES educator (user_id) ON DELETE RESTRICT
);

-- COMPONENT_NEEDED: TUTORIAL covers COMPONENT (m:n).
-- quantity is not in the ER diagram: the cost table needs it, like REQUIRES has for projects.
CREATE TABLE component_needed (
  tutorial_id  INT  NOT NULL,
  component_id INT  NOT NULL,
  quantity     INT  NOT NULL DEFAULT 1,
  PRIMARY KEY (tutorial_id, component_id),
  CONSTRAINT chk_needed_qty CHECK (quantity > 0),
  CONSTRAINT fk_needed_tutorial FOREIGN KEY (tutorial_id)
    REFERENCES tutorial (tutorial_id) ON DELETE CASCADE,
  CONSTRAINT fk_needed_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

-- TUTORIAL_EXTRA: what a tutorial needs that this shop doesn't sell. est_price is a rough price for one at other shops.
-- Not in the ER diagram.
CREATE TABLE tutorial_extra (
  tutorial_id INT            NOT NULL,
  item        VARCHAR(100)   NOT NULL,
  quantity    INT            NOT NULL DEFAULT 1,
  est_price   DECIMAL(10,2)  NOT NULL,
  PRIMARY KEY (tutorial_id, item),
  CONSTRAINT chk_extra_qty   CHECK (quantity > 0),
  CONSTRAINT chk_extra_price CHECK (est_price > 0),
  CONSTRAINT fk_extra_tutorial FOREIGN KEY (tutorial_id)
    REFERENCES tutorial (tutorial_id) ON DELETE CASCADE
);

-- PROJECT: something to build. based_on is a recursive 1:n; total_cost is derived, so it is not stored.
-- circuit_diagram is a file under public/, like component_image.image.
CREATE TABLE project (
  project_id      INT           NOT NULL AUTO_INCREMENT,
  title           VARCHAR(120)  NOT NULL,
  difficulty      VARCHAR(10)   NOT NULL,
  circuit_diagram VARCHAR(255)  NULL,
  based_on        INT           NULL,
  PRIMARY KEY (project_id),
  CONSTRAINT chk_project_difficulty CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  CONSTRAINT fk_project_based_on FOREIGN KEY (based_on)
    REFERENCES project (project_id) ON DELETE SET NULL
);

-- PROJECT_STEP (multivalued attribute). step_no is not in the ER diagram: it keeps the steps in order.
CREATE TABLE project_step (
  project_id INT           NOT NULL,
  step       VARCHAR(500)  NOT NULL,
  step_no    INT           NOT NULL,
  PRIMARY KEY (project_id, step),
  UNIQUE KEY uq_step_order (project_id, step_no),
  CONSTRAINT fk_step_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE
);

-- PROJECT_TOOL (multivalued attribute): tools, and small things the store does not sell
-- Only tool is in the ER diagram. est_price is a rough price for one at other shops (NULL: not counted).
-- reusable: one is enough, however many of the project you build.
CREATE TABLE project_tool (
  project_id INT            NOT NULL,
  tool       VARCHAR(100)   NOT NULL,
  quantity   INT            NOT NULL DEFAULT 1,
  est_price  DECIMAL(10,2)  NULL,
  reusable   BOOLEAN        NOT NULL DEFAULT FALSE,
  PRIMARY KEY (project_id, tool),
  CONSTRAINT chk_tool_qty   CHECK (quantity > 0),
  CONSTRAINT chk_tool_price CHECK (est_price > 0),
  CONSTRAINT fk_tool_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE
);

-- REQUIRES: PROJECT requires COMPONENT (m:n). Every project needs at least one part (total);
-- scripts/db-reset.mjs checks that, because a foreign key can't.
CREATE TABLE requires (
  project_id   INT  NOT NULL,
  component_id INT  NOT NULL,
  quantity     INT  NOT NULL,
  PRIMARY KEY (project_id, component_id),
  CONSTRAINT chk_requires_quantity CHECK (quantity > 0),
  CONSTRAINT fk_requires_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE,
  CONSTRAINT fk_requires_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE RESTRICT
);

-- FEATURES: TUTORIAL features PROJECT (m:n)
CREATE TABLE features (
  tutorial_id INT  NOT NULL,
  project_id  INT  NOT NULL,
  PRIMARY KEY (tutorial_id, project_id),
  CONSTRAINT fk_features_tutorial FOREIGN KEY (tutorial_id)
    REFERENCES tutorial (tutorial_id) ON DELETE CASCADE,
  CONSTRAINT fk_features_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE
);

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

-- Specialization of USER (overlapping: one user can be a customer and staff).
-- EDUCATOR comes with the tutorials phase.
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

-- VOUCHER: a discount code. Here because ORDER references it; nothing uses vouchers yet.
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

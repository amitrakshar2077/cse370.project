-- Electro2077 · tables: cart and reviews, orders
-- Runs after components and people. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Cart and reviews
-- ---------------------------------------------------------------------------
-- CART:      a CUSTOMER has one cart (1:1, so customer_id is unique), made when they first add a part.
--
-- CART_ITEM: COMPONENT added to CART (m:n, with a quantity).
--
-- REVIEW:    a CUSTOMER rates and comments on a COMPONENT, once per pair.
-- ---------------------------------------------------------------------------

CREATE TABLE cart (
  cart_id     INT       NOT NULL AUTO_INCREMENT,
  created_at  DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer_id INT       NOT NULL,
  PRIMARY KEY (cart_id),
  UNIQUE KEY uq_cart_customer (customer_id),
  CONSTRAINT fk_cart_customer FOREIGN KEY (customer_id)
    REFERENCES customer (user_id) ON DELETE CASCADE
);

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












-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
-- VOUCHER:     a discount code, in capitals. It works up to and including its expiry day.
--
-- ORDER:       renamed orders: ORDER is a reserved word. A CUSTOMER places many.
--              order_total is derived in the ER diagram, so it is worked out from ORDER_ITEM, not stored.
--
-- ORDER_ITEM:  ORDER contains COMPONENT (m:n). unit_price is the price on the day of the order.
--
-- TRANSACTION: how an ORDER is paid (1:1, so order_id is unique). amount is what was charged that day.
--              Cash on delivery has no paid_at until the customer pays.
--
-- SHIPMENT:    how an ORDER is sent (1:1, so order_id is unique). Made at checkout, when the customer picks
--              a courier and agrees to the charge. How far it is on its way is orders.status.
-- ---------------------------------------------------------------------------

CREATE TABLE voucher (
  code     VARCHAR(30)   NOT NULL,
  discount DECIMAL(5,2)  NOT NULL,   -- percent off the order
  expiry   DATE          NOT NULL,
  PRIMARY KEY (code),
  CONSTRAINT chk_voucher_discount CHECK (discount > 0 AND discount <= 100)
);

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

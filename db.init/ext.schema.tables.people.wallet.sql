-- Electro2077 · tables: wallet
-- Runs after people and cart.orders. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Wallet (not in the diagram)
-- ---------------------------------------------------------------------------
-- WALLET_ENTRY: money going in (+) and out (-) of a CUSTOMER's wallet. Not in the ER diagram.
--               The balance is the sum of the amounts, so it is worked out, not stored.
--               source is how the money came in (bkash, nagad, card, or points turned into money),
--               the order it paid for, or the order it was refunded for.
-- ---------------------------------------------------------------------------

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

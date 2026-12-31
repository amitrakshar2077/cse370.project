-- Electro2077 · tables: support tickets
-- Runs after people and cart.orders. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Support tickets (not in the diagram)
-- ---------------------------------------------------------------------------
-- TICKET:         a CUSTOMER asks for something and STAFF answer. Not in the ER diagram.
--                 A refund ticket is about one delivered ORDER (one per order, so order_id is unique);
--                 a help ticket is just a message.
--                 message is what the customer asked first, everything written after it is in TICKET_MESSAGE.
--                 An answered help ticket opens again when the customer writes back.
--
-- TICKET_MESSAGE: the conversation in a TICKET, from the customer or from STAFF. Not in the ER diagram.
--                 body can be empty, if there is only a file.
--
-- TICKET_FILE:    a picture or document sent with a message. Not in the ER diagram.
--                 message_id is NULL for the files of the first message, because that one is in TICKET.
--                 The file itself is in here too, not in a folder: a folder under public/ could be opened by everybody.
-- ---------------------------------------------------------------------------

CREATE TABLE ticket (
  ticket_id   INT           NOT NULL AUTO_INCREMENT,
  kind        VARCHAR(10)   NOT NULL,
  message     VARCHAR(500)  NOT NULL,
  status      VARCHAR(10)   NOT NULL DEFAULT 'open',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer_id INT           NOT NULL,
  order_id    INT           NULL,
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

CREATE TABLE ticket_message (
  message_id INT            NOT NULL AUTO_INCREMENT,
  ticket_id  INT            NOT NULL,
  user_id    INT            NOT NULL,
  body       VARCHAR(2000)  NOT NULL,
  sent_at    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id),
  CONSTRAINT fk_message_ticket FOREIGN KEY (ticket_id)
    REFERENCES ticket (ticket_id) ON DELETE CASCADE,
  CONSTRAINT fk_message_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE RESTRICT
);

CREATE TABLE ticket_file (
  file_id    INT           NOT NULL AUTO_INCREMENT,
  ticket_id  INT           NOT NULL,
  message_id INT           NULL,
  name       VARCHAR(120)  NOT NULL,
  type       VARCHAR(40)   NOT NULL,
  size       INT           NOT NULL,   -- bytes
  content    MEDIUMBLOB    NOT NULL,
  PRIMARY KEY (file_id),
  CONSTRAINT chk_file_type CHECK (type IN ('image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf', 'text/plain')),
  CONSTRAINT chk_file_size CHECK (size > 0),
  CONSTRAINT fk_file_ticket FOREIGN KEY (ticket_id)
    REFERENCES ticket (ticket_id) ON DELETE CASCADE,
  CONSTRAINT fk_file_message FOREIGN KEY (message_id)
    REFERENCES ticket_message (message_id) ON DELETE CASCADE
);

-- Electro2077 · tables: people
-- Runs after schema.tables.sql, which lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
-- USER:       renamed users: USER is a reserved word.
--
-- USER_PHONE: USER's multivalued attribute PHONE. Saved as + and digits, so one number is always written one way.
--
-- CUSTOMER, STAFF, EDUCATOR:
--             specialization of USER: overlapping, one user can be a customer, staff and an educator.
-- ---------------------------------------------------------------------------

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

CREATE TABLE user_phone (
  user_id INT          NOT NULL,
  phone   VARCHAR(16)  NOT NULL,
  PRIMARY KEY (user_id, phone),
  CONSTRAINT chk_user_phone CHECK (phone REGEXP '^[+][0-9]{8,15}$'),
  CONSTRAINT fk_phone_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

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

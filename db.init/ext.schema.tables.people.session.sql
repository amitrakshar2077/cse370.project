-- Electro2077 · tables: login sessions
-- Runs after people. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Login sessions (not in the diagram)
-- ---------------------------------------------------------------------------
-- USER_SESSION: who is logged in on which browser. Needed by the site, not part of the ER diagram.
--               token_hash is the SHA-256 of the random token in the browser's cookie.
-- ---------------------------------------------------------------------------

CREATE TABLE user_session (
  token_hash CHAR(64)  NOT NULL,
  user_id    INT       NOT NULL,
  expires_at DATETIME  NOT NULL,
  PRIMARY KEY (token_hash),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE
);

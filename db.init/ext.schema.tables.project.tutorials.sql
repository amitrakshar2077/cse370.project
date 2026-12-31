-- Electro2077 · tables: extras for tutorials
-- Runs after project.tutorials. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Tutorial extras (not in the diagram)
-- ---------------------------------------------------------------------------
-- TUTORIAL_COMPONENTS_EXTRA: what a tutorial needs that this shop doesn't sell. Not in the ER diagram.
--                            est_price is a rough price for one at other shops.
-- ---------------------------------------------------------------------------

CREATE TABLE tutorial_components_extra (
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

-- Electro2077 · tables: schematics of the parts
-- Runs after components. schema.tables.sql lists all the files.
--
-- An older database doesn't have these two tables. This adds them, and changes nothing else:
--   mariadb -u root electro2077 < db.init/ext.schema.tables.components.schematics.sql
-- Then run data.components.schematics.sql the same way, its command is at its top.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Schematics (not in the diagram)
-- ---------------------------------------------------------------------------
-- SCHEMATIC:      a typical circuit for one COMPONENT. A component can have more than one.
--                 drawing is the picture as text, one line for each symbol and wire. src/schematics/drawing.ts explains it.
--                 The symbol of a part isn't in here. The site makes it from the subtype and the PIN rows.
--
-- SCHEMATIC_PART: the other components in that circuit, m:n. ref is the name in the drawing, like R1.
--                 A name in the drawing without a row here is something that this shop doesn't sell.
-- ---------------------------------------------------------------------------

CREATE TABLE schematic (
  schematic_id INT           NOT NULL AUTO_INCREMENT,
  component_id INT           NOT NULL,
  title        VARCHAR(100)  NOT NULL,
  note         VARCHAR(400)  NULL,
  drawing      TEXT          NOT NULL,
  PRIMARY KEY (schematic_id),
  CONSTRAINT fk_schematic_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE schematic_part (
  schematic_id INT         NOT NULL,
  ref          VARCHAR(8)  NOT NULL,
  component_id INT         NOT NULL,
  PRIMARY KEY (schematic_id, ref),
  CONSTRAINT fk_schematic_part_schematic FOREIGN KEY (schematic_id)
    REFERENCES schematic (schematic_id) ON DELETE CASCADE,
  CONSTRAINT fk_schematic_part_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

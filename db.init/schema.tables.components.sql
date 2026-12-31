-- Electro2077 · tables: components
-- Runs after companies. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Components
-- ---------------------------------------------------------------------------
-- CATEGORY:        recursive: subcategory_of, 1:n.
--
-- COMPONENT:       belongs to one CATEGORY; alternative_of is a recursive 1:n.
--                  brand_id and manufacturer_id are not in the diagram. NULL = nobody knows, like most cheap modules.
--
-- COMPONENT_IMAGE: multivalued attribute.
--
-- RESISTOR, CAPACITOR, IC, MICROCONTROLLER, SENSOR, MODULE:
--                  specialization of COMPONENT: disjoint, total.
--                  Each component has exactly one row in exactly one of these six tables.
--
-- PIN:             weak entity owned by COMPONENT.
--
-- PRICE_HISTORY:   weak entity, identifying relationship price_log.
--                  Every price change on COMPONENT is logged automatically, by the trigger trg_component_price_log.
-- ---------------------------------------------------------------------------

CREATE TABLE category (
  category_id INT          NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,
  parent_id   INT          NULL,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_category_name_parent (name, parent_id),
  CONSTRAINT fk_category_parent FOREIGN KEY (parent_id)
    REFERENCES category (category_id) ON DELETE RESTRICT
);

CREATE TABLE component (
  component_id    INT            NOT NULL AUTO_INCREMENT,
  name            VARCHAR(120)   NOT NULL,
  price           DECIMAL(10,2)  NOT NULL,
  stock_qty       INT            NOT NULL DEFAULT 0,
  description     TEXT           NULL,
  package         VARCHAR(40)    NULL,
  datasheet       VARCHAR(255)   NULL,
  category_id     INT            NOT NULL,
  alternative_of  INT            NULL,
  brand_id        INT            NULL,
  manufacturer_id INT            NULL,
  PRIMARY KEY (component_id),
  CONSTRAINT chk_component_price CHECK (price >= 0),
  CONSTRAINT chk_component_stock CHECK (stock_qty >= 0),
  CONSTRAINT fk_component_category FOREIGN KEY (category_id)
    REFERENCES category (category_id) ON DELETE RESTRICT,
  CONSTRAINT fk_component_alternative FOREIGN KEY (alternative_of)
    REFERENCES component (component_id) ON DELETE SET NULL,
  CONSTRAINT fk_component_brand FOREIGN KEY (brand_id)
    REFERENCES brand (company_id) ON DELETE SET NULL,
  CONSTRAINT fk_component_manufacturer FOREIGN KEY (manufacturer_id)
    REFERENCES manufacturer (company_id) ON DELETE SET NULL
);

CREATE TABLE component_image (
  component_id INT          NOT NULL,
  image        VARCHAR(255) NOT NULL,
  PRIMARY KEY (component_id, image),
  CONSTRAINT fk_image_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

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

CREATE TABLE pin (
  component_id INT           NOT NULL,
  pin_no       INT           NOT NULL,
  label        VARCHAR(20)   NOT NULL,
  `function`   VARCHAR(120)  NOT NULL,
  PRIMARY KEY (component_id, pin_no),
  CONSTRAINT fk_pin_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE price_history (
  component_id INT            NOT NULL,
  changed_at   DATETIME       NOT NULL,
  old_price    DECIMAL(10,2)  NOT NULL,
  new_price    DECIMAL(10,2)  NOT NULL,
  PRIMARY KEY (component_id, changed_at),
  CONSTRAINT fk_price_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TRIGGER trg_component_price_log
AFTER UPDATE ON component
FOR EACH ROW
  INSERT INTO price_history (component_id, changed_at, old_price, new_price)
  SELECT NEW.component_id, NOW(), OLD.price, NEW.price
  FROM DUAL
  WHERE OLD.price <> NEW.price;

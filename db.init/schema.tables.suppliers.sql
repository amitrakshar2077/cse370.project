-- Electro2077 · tables: suppliers
-- Runs after components and people. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Suppliers
-- ---------------------------------------------------------------------------
-- SUPPLIER:           who the store buys its parts from.
--                     A COMPANY, so supplier_id is its company_id, and its name is in COMPANY (ext.schema.tables.companies.sql).
--
-- SUPPLIER_BRAND:     SUPPLIER's multivalued attribute BRAND. Here it points to BRAND (m:n), so a brand is only written once.
--
-- SUPPLIER_COMPONENT: SUPPLIER can supply COMPONENT (m:n).
--
-- RESTOCK:            STAFF logs that a SUPPLIER delivered a COMPONENT.
--                     The site adds quantity to component.stock_qty in the same transaction.
-- ---------------------------------------------------------------------------

CREATE TABLE supplier (
  supplier_id INT          NOT NULL,
  phone       VARCHAR(25)  NOT NULL,
  PRIMARY KEY (supplier_id),
  CONSTRAINT fk_supplier_company FOREIGN KEY (supplier_id)
    REFERENCES company (company_id) ON DELETE CASCADE
);

CREATE TABLE supplier_brand (
  supplier_id INT  NOT NULL,
  brand_id    INT  NOT NULL,
  PRIMARY KEY (supplier_id, brand_id),
  CONSTRAINT fk_sb_supplier FOREIGN KEY (supplier_id)
    REFERENCES supplier (supplier_id) ON DELETE CASCADE,
  CONSTRAINT fk_sb_brand FOREIGN KEY (brand_id)
    REFERENCES brand (company_id) ON DELETE CASCADE
);

CREATE TABLE supplier_component (
  supplier_id         INT  NOT NULL,
  available_component INT  NOT NULL,
  PRIMARY KEY (supplier_id, available_component),
  CONSTRAINT fk_sc_supplier FOREIGN KEY (supplier_id)
    REFERENCES supplier (supplier_id) ON DELETE CASCADE,
  CONSTRAINT fk_sc_component FOREIGN KEY (available_component)
    REFERENCES component (component_id) ON DELETE CASCADE
);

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

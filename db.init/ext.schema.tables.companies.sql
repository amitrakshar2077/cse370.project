-- Electro2077 · tables: companies
-- Runs before components and suppliers, because both point to it. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Companies (not in the diagram)
-- ---------------------------------------------------------------------------
-- COMPANY:      every company the store knows, once. Its name is only saved here.
--
-- BRAND, MANUFACTURER, SUPPLIER:
--               specialization of COMPANY: overlapping, total, like CUSTOMER, STAFF and EDUCATOR of USER.
--               Texas Instruments is a brand and a manufacturer. A supplier can also sell its own brand.
--               SUPPLIER is in schema.tables.suppliers.sql, because the diagram has that one.
--
-- BRAND:        the name printed on a part.          component.brand_id
--
-- MANUFACTURER: the company whose factory makes it.  component.manufacturer_id
-- ---------------------------------------------------------------------------

CREATE TABLE company (
  company_id INT           NOT NULL AUTO_INCREMENT,
  name       VARCHAR(100)  NOT NULL,
  PRIMARY KEY (company_id),
  UNIQUE KEY uq_company_name (name)
);

CREATE TABLE brand (
  company_id INT  NOT NULL,
  PRIMARY KEY (company_id),
  CONSTRAINT fk_brand_company FOREIGN KEY (company_id)
    REFERENCES company (company_id) ON DELETE CASCADE
);

CREATE TABLE manufacturer (
  company_id INT  NOT NULL,
  PRIMARY KEY (company_id),
  CONSTRAINT fk_manufacturer_company FOREIGN KEY (company_id)
    REFERENCES company (company_id) ON DELETE CASCADE
);

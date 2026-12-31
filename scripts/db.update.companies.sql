-- Adds COMPANY, BRAND and MANUFACTURER to a database that was made before 2026-12-31, and keeps everything in it.
-- `npm run db:reset` also gives you these tables, but it deletes all accounts, orders and changes. This doesn't.
--
-- Make a backup first, because MariaDB can't undo changes to tables. It goes outside of the project, because it has
-- everybody's emails in it. Run these once, in PowerShell, in the folder of the project:
--
--   & "C:\nitro\MariaDB 12.3\bin\mariadb-dump.exe" -u root --hex-blob --result-file=..\electro2077.backup.sql electro2077
--   Get-Content scripts\db.update.companies.sql | & "C:\nitro\MariaDB 12.3\bin\mariadb.exe" -u root electro2077
--
-- Don't use `source` for it, that goes on after an error. This way it stops at the first one. "Table 'company' already exists" means that it already ran.

SET lock_wait_timeout = 10;


-- ---------------------------------------------------------------------------
-- Part 1: the new tables, filled from the old columns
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

-- Suppliers keep their number, so restocks and supplied parts still point to the right one.
INSERT INTO company (company_id, name)
SELECT supplier_id, name FROM supplier;

INSERT INTO company (name)
SELECT DISTINCT brand FROM supplier_brand
WHERE brand NOT IN (SELECT name FROM supplier)
ORDER BY brand;

INSERT INTO company (name)
SELECT 'Microchip' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM company WHERE name = 'Microchip');

INSERT INTO brand (company_id)
SELECT company_id FROM company
WHERE name = 'Microchip' OR name IN (SELECT brand FROM supplier_brand);

INSERT INTO manufacturer (company_id)
SELECT company_id FROM company
WHERE name IN ('AOSONG', 'Microchip', 'STMicroelectronics', 'Texas Instruments', 'Vishay', 'Yageo');

ALTER TABLE component
  ADD COLUMN brand_id        INT NULL,
  ADD COLUMN manufacturer_id INT NULL,
  ADD CONSTRAINT fk_component_brand FOREIGN KEY (brand_id)
    REFERENCES brand (company_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_component_manufacturer FOREIGN KEY (manufacturer_id)
    REFERENCES manufacturer (company_id) ON DELETE SET NULL;

-- The sample parts, by name, in case somebody's numbers are different.
UPDATE component co
SET co.brand_id        = (SELECT b.company_id FROM brand b        JOIN company c ON c.company_id = b.company_id WHERE c.name = 'Texas Instruments'),
    co.manufacturer_id = (SELECT m.company_id FROM manufacturer m JOIN company c ON c.company_id = m.company_id WHERE c.name = 'Texas Instruments')
WHERE co.name IN ('NE555 timer', '74HC595 shift register', 'LM358 dual op-amp', 'LM7805 5 V regulator', 'LM35 temperature sensor');

UPDATE component co
SET co.brand_id        = (SELECT b.company_id FROM brand b        JOIN company c ON c.company_id = b.company_id WHERE c.name = 'Microchip'),
    co.manufacturer_id = (SELECT m.company_id FROM manufacturer m JOIN company c ON c.company_id = m.company_id WHERE c.name = 'Microchip')
WHERE co.name = 'ATmega328P-PU';

UPDATE component co
SET co.brand_id        = (SELECT b.company_id FROM brand b        JOIN company c ON c.company_id = b.company_id WHERE c.name = 'Raspberry Pi')
WHERE co.name = 'Raspberry Pi Pico';

UPDATE component co
SET co.brand_id        = (SELECT b.company_id FROM brand b        JOIN company c ON c.company_id = b.company_id WHERE c.name = 'AOSONG'),
    co.manufacturer_id = (SELECT m.company_id FROM manufacturer m JOIN company c ON c.company_id = m.company_id WHERE c.name = 'AOSONG')
WHERE co.name IN ('DHT22 temperature and humidity sensor', 'DHT11 temperature and humidity sensor');

ALTER TABLE supplier_brand
  ADD COLUMN brand_id INT NULL;

UPDATE supplier_brand sb
JOIN company c ON c.name = sb.brand
SET sb.brand_id = c.company_id;


-- ---------------------------------------------------------------------------
-- Part 2: the old columns go. Everything in them is in COMPANY now
-- ---------------------------------------------------------------------------

ALTER TABLE supplier_brand
  DROP FOREIGN KEY fk_brand_supplier,
  DROP PRIMARY KEY,
  DROP COLUMN brand,
  MODIFY brand_id INT NOT NULL,
  ADD PRIMARY KEY (supplier_id, brand_id),
  ADD CONSTRAINT fk_sb_supplier FOREIGN KEY (supplier_id)
    REFERENCES supplier (supplier_id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_sb_brand FOREIGN KEY (brand_id)
    REFERENCES brand (company_id) ON DELETE CASCADE;

ALTER TABLE supplier
  DROP COLUMN name,
  MODIFY supplier_id INT NOT NULL,
  ADD CONSTRAINT fk_supplier_company FOREIGN KEY (supplier_id)
    REFERENCES company (company_id) ON DELETE CASCADE;

-- Electro2077 · COMPONENT_IMAGE rows: one photo for each part.
-- Still without one: 27 (HC-05) and 29 (OLED display), we found no photo that is free to use.
-- The photos are in db.init/images/, and `image` is only the name of the file.
-- Who made them, and under which license, is in db.init/images/credits.json.
--
-- It only adds rows that aren't there yet. So a database that already has data can run it too:
--   mariadb -u root electro2077 < db.init/data.components.images.sql
USE electro2077;

INSERT IGNORE INTO component_image (component_id, image) VALUES
  (1,  'resistor-10k.jpg'),
  (2,  'resistor-220.jpg'),
  (3,  'resistor-metal-film.jpg'),
  (4,  'potentiometer.jpg'),
  (5,  'capacitor-100nf.jpg'),
  (6,  'capacitor-22pf.jpg'),
  (7,  'capacitor-100uf.jpg'),
  (8,  'capacitor-1000uf.jpg'),
  (9,  'ne555.jpg'),
  (10, '74hc595.jpg'),
  (11, 'lm358.jpg'),
  (12, 'lm7805.jpg'),
  (13, 'ams1117.jpg'),
  (14, 'atmega328p.jpg'),
  (15, 'arduino-uno-r3.jpg'),
  (16, 'arduino-nano.jpg'),
  (17, 'esp32-devkit.jpg'),
  (18, 'nodemcu-esp8266.jpg'),
  (19, 'raspberry-pi-pico.jpg'),
  (20, 'stm32-blue-pill.jpg'),
  (21, 'dht22.jpg'),
  (22, 'dht11.jpg'),
  (23, 'lm35.jpg'),
  (24, 'hc-sr04.jpg'),
  (25, 'hc-sr501.jpg'),
  (26, 'mpu-6050.jpg'),
  (28, 'nrf24l01.jpg'),
  (30, 'lcd-16x2.jpg'),
  (31, 'l298n.jpg'),
  (32, 'lm2596.jpg');

-- Electro2077 · 38 more parts (33 to 70) and 8 more categories (23 to 30). Prices in BDT, they are guesses.
--
-- It needs the companies from data.user.sql, so it runs after that one.
-- A database that already has data can run it too, once:
--   mariadb -u root --default-character-set=utf8mb4 electro2077 < db.init/data.components.more.sql
-- If one of the ids is taken there, it stops and adds nothing.
USE electro2077;

START TRANSACTION;

INSERT INTO category (category_id, name, parent_id) VALUES
  (23, 'Film capacitors', 5),
  (24, 'Tantalum capacitors', 5),
  (25, 'Driver ICs', 8),
  (26, 'Memory', 8),
  (27, 'Light', 16),
  (28, 'Gas and air quality', 16),
  (29, 'Soil and water', 16),
  (30, 'Relays, clocks and storage', 19);

INSERT INTO component
  (component_id, name, price, stock_qty, description, package, datasheet, category_id, alternative_of)
VALUES
  -- Passives
  (33, '4.7kΩ resistor, ¼ W', 1.00, 1900, 'Carbon film, 5% tolerance. The usual pull-up for I²C and for the DS18B20.', 'Axial THT', NULL, 3, NULL),
  (34, '100kΩ rotary potentiometer', 25.00, 90, 'Linear taper, 3 pins, panel mount with a 6 mm shaft.', 'Panel mount', NULL, 4, NULL),
  (35, '10kΩ multi-turn trimmer', 20.00, 160, 'Set it once with a small screwdriver. About 25 turns from end to end, so it is easy to set exactly.', '3296W', NULL, 4, 4),
  (36, '10nF ceramic capacitor, 50 V', 2.00, 1100, 'Bypass capacitor for the CTRL pin of an NE555, and for small filters.', 'Radial 2.54 mm', NULL, 6, NULL),
  (37, '10µF electrolytic capacitor, 50 V', 3.00, 800, 'Smoothing and timing in small circuits. Polarised: mind the stripe.', 'Radial 5 mm', NULL, 7, NULL),
  (38, '100nF polyester film capacitor, 100 V', 5.00, 420, 'Steadier than a ceramic one, for audio and timing. Not polarised.', 'Radial 5 mm', NULL, 23, 5),
  (39, '1µF polyester film capacitor, 250 V', 15.00, 130, 'Metallised polyester, for coupling audio signals. Not polarised.', 'Radial 15 mm', NULL, 23, NULL),
  (40, '10µF tantalum capacitor, 16 V', 12.00, 240, 'Small and steady. Polarised: the marked leg is plus, and backwards it can burn.', 'Radial 2.54 mm', NULL, 24, 37),
  (41, '1µF tantalum capacitor, 35 V', 10.00, 6, 'For the output of small regulators. Polarised: the marked leg is plus.', 'Radial 2.54 mm', NULL, 24, NULL),

  -- Integrated circuits
  (42, 'CD4017 decade counter', 20.00, 210, 'Turns on 10 outputs one after another, one step for each clock pulse. Good for LED chasers with an NE555.', 'DIP-16', 'https://www.ti.com/lit/ds/symlink/cd4017b.pdf', 9, NULL),
  (43, '74HC04 hex inverter', 18.00, 180, 'Six NOT gates in one chip, 2–6 V.', 'DIP-14', 'https://www.ti.com/lit/ds/symlink/sn74hc04.pdf', 9, NULL),
  (44, 'LM386 audio amplifier', 25.00, 190, 'Drives a small speaker from a battery. Gain of 20, up to 200 with one more capacitor.', 'DIP-8', 'https://www.ti.com/lit/ds/symlink/lm386.pdf', 10, NULL),
  (45, 'LM324 quad op-amp', 18.00, 230, 'Four general-purpose op-amps that run from a single supply.', 'DIP-14', 'https://www.ti.com/lit/ds/symlink/lm324.pdf', 10, 11),
  (46, 'LM317 adjustable regulator', 25.00, 260, 'Linear regulator, 1.25–37 V out, up to 1.5 A. Two resistors set the voltage.', 'TO-220', 'https://www.ti.com/lit/ds/symlink/lm317.pdf', 11, 12),
  (47, 'L293D motor driver', 90.00, 110, 'Drives two small DC motors or one stepper, 600 mA per channel. The protection diodes are built in.', 'DIP-16', 'https://www.ti.com/lit/ds/symlink/l293d.pdf', 25, 31),
  (48, 'ULN2003A driver', 25.00, 170, 'Seven outputs that switch up to 500 mA each. For relays, LED strips and the 28BYJ-48 stepper.', 'DIP-16', 'https://www.ti.com/lit/ds/symlink/uln2003a.pdf', 25, NULL),
  (49, '24LC256 EEPROM, 32 KB', 80.00, 60, 'Keeps settings and logs without power. Up to 8 of them on one I²C bus.', 'DIP-8', NULL, 26, NULL),
  (50, 'W25Q64 flash memory, 8 MB', 90.00, 45, 'Fast SPI memory for pictures, sounds and long logs. 2.7–3.6 V only.', 'SOIC-8', NULL, 26, 49),

  -- Boards
  (51, 'Arduino Mega 2560 (compatible)', 1850.00, 18, 'For big projects: 54 digital and 16 analog pins, and 256 KB flash.', 'Board', NULL, 13, 15),
  (52, 'ESP32-CAM', 950.00, 22, 'ESP32 with a 2 MP camera and a microSD slot. It has no USB port, so it needs a USB-serial adapter.', 'Board', NULL, 14, 17),
  (53, 'Raspberry Pi Pico W', 950.00, 9, 'The Pico with Wi-Fi, same size and same pins.', 'Board', NULL, 15, 19),

  -- Sensors
  (54, 'DS18B20 temperature sensor', 120.00, 140, '−55 to 125 °C, ±0.5 °C near room temperature. Many of them can share one data wire.', 'TO-92', NULL, 17, 23),
  (55, 'VL53L0X laser distance sensor', 350.00, 35, 'Measures up to about 2 m with a laser, on I²C. Smaller and faster than the HC-SR04.', 'Module', NULL, 18, 24),
  (56, 'LDR light sensor, 5 mm', 10.00, 650, 'Its resistance falls when it gets brighter. Use it with a 10 kΩ resistor as a divider.', 'Radial 5 mm', NULL, 27, NULL),
  (57, 'BH1750 light sensor', 180.00, 55, 'Gives the brightness in lux over I²C, 1 to 65535. On a GY-302 breakout board.', 'Module', NULL, 27, 56),
  (58, 'MQ-2 gas and smoke sensor', 160.00, 85, 'Reacts to LPG, smoke and other gases that burn. Needs a few minutes to warm up. For learning, not as a safety alarm.', 'Module', NULL, 28, NULL),
  (59, 'MQ-135 air quality sensor', 180.00, 0, 'Reacts to ammonia, alcohol and smoke. It can’t tell them apart. Needs time to warm up.', 'Module', NULL, 28, NULL),
  (60, 'Capacitive soil moisture sensor', 130.00, 95, 'Analog output. No bare metal in the soil, so it doesn’t rust like the two-pronged ones.', 'Module', NULL, 29, NULL),
  (61, 'YF-S201 water flow sensor', 380.00, 20, 'Counts the water in a ½ inch pipe, 1 to 30 litres a minute. One pulse for about 2.2 ml.', '½ inch pipe', NULL, 29, NULL),

  -- Modules
  (62, 'SIM800L GSM module', 480.00, 28, 'Sends SMS and makes calls with a 2G SIM card. Needs 2 A for short moments, so not from an Arduino pin.', 'Module', NULL, 20, NULL),
  (63, 'RC522 RFID reader', 220.00, 70, 'Reads and writes 13.56 MHz cards from a few centimetres away. 3.3 V only.', 'Module', NULL, 20, NULL),
  (64, '1.8" color TFT display, 128×160', 450.00, 32, 'ST7735 display with 65,000 colors, over SPI.', 'Module', NULL, 21, 29),
  (65, 'MAX7219 8×8 LED matrix', 180.00, 48, '64 red LEDs from 3 pins. Several of them can be chained for a scrolling text.', 'Module', NULL, 21, NULL),
  (66, 'MT3608 boost converter', 90.00, 115, 'Adjustable step-up converter, 2–24 V in, up to 28 V out.', 'Module', NULL, 22, NULL),
  (67, '1-channel relay module, 5 V', 90.00, 130, 'Switches one bigger load with an Arduino pin. Never work on mains voltage without somebody who knows how.', 'Module', NULL, 30, NULL),
  (68, '4-channel relay module, 5 V', 280.00, 40, 'Four relays that switch separately. Never work on mains voltage without somebody who knows how.', 'Module', NULL, 30, 67),
  (69, 'DS3231 real-time clock', 220.00, 65, 'Keeps the date and time while the power is off, wrong by about a minute a year at most.', 'Module', NULL, 30, NULL),
  (70, 'MicroSD card module', 80.00, 90, 'Logs data to a memory card over SPI. Works with 5 V boards.', 'Module', NULL, 30, NULL);

-- Disjoint, total specialization: one subtype row per component.
INSERT INTO resistor (component_id, resistance, tolerance) VALUES
  (33, 4700, 5), (34, 100000, 20), (35, 10000, 10);

INSERT INTO capacitor (component_id, capacitance, voltage) VALUES
  (36, 0.01, 50), (37, 10, 50), (38, 0.1, 100), (39, 1, 250), (40, 10, 16), (41, 1, 35);

INSERT INTO ic (component_id, pin_count, ic_family) VALUES
  (42, 16, 'CD4000 logic'), (43, 14, '74HC logic'), (44, 8, 'Audio amplifier'), (45, 14, 'Op-amp'),
  (46, 3, 'Adjustable regulator'), (47, 16, 'Motor driver'), (48, 16, 'Darlington driver'),
  (49, 8, 'EEPROM'), (50, 8, 'Flash memory');

INSERT INTO microcontroller (component_id, architecture, clock_mhz) VALUES
  (51, 'AVR 8-bit', 16), (52, 'Xtensa LX6 dual-core', 240), (53, 'ARM Cortex-M0+ dual-core', 133);

INSERT INTO sensor (component_id, sensor_type, op_voltage) VALUES
  (54, 'Temperature', '3–5.5 V'),
  (55, 'Distance (laser)', '3.3–5 V'),
  (56, 'Light', 'up to 150 V'),
  (57, 'Light', '3.3–5 V'),
  (58, 'Gas and smoke', '5 V'),
  (59, 'Air quality', '5 V'),
  (60, 'Soil moisture', '3.3–5.5 V'),
  (61, 'Water flow', '5–18 V');

INSERT INTO module (component_id, interface, input_voltage) VALUES
  (62, 'UART', '3.4–4.4 V'), (63, 'SPI', '3.3 V'),
  (64, 'SPI', '3.3–5 V'), (65, 'SPI', '5 V'),
  (66, 'None (solder pads)', '2–24 V'),
  (67, 'GPIO', '5 V'), (68, 'GPIO', '5 V'),
  (69, 'I²C', '3.3–5.5 V'), (70, 'SPI', '4.5–5.5 V');

INSERT INTO pin (component_id, pin_no, label, function) VALUES
  (44, 1, 'GAIN', 'With a 10 µF capacitor to pin 8 the gain is 200'),
  (44, 2, 'IN−', 'Inverting input'),
  (44, 3, 'IN+', 'Non-inverting input'),
  (44, 4, 'GND', 'Ground'),
  (44, 5, 'OUT', 'Output, to the speaker through a capacitor'),
  (44, 6, 'VS', 'Supply, 4–12 V'),
  (44, 7, 'BYPASS', 'Capacitor to ground against supply noise'),
  (44, 8, 'GAIN', 'See pin 1'),
  (46, 1, 'ADJ', 'Two resistors here set the output voltage'),
  (46, 2, 'OUT', 'Regulated output, also the tab'),
  (46, 3, 'IN', 'Input, at least 3 V more than the output'),
  (49, 1, 'A0', 'Address bit 0'),
  (49, 2, 'A1', 'Address bit 1'),
  (49, 3, 'A2', 'Address bit 2'),
  (49, 4, 'GND', 'Ground'),
  (49, 5, 'SDA', 'I²C data'),
  (49, 6, 'SCL', 'I²C clock'),
  (49, 7, 'WP', 'High = nothing can be written; tie to ground for normal use'),
  (49, 8, 'VCC', 'Supply, 2.5–5.5 V'),
  (54, 1, 'GND', 'Ground'),
  (54, 2, 'DQ', 'Single-wire data; 4.7 kΩ pull-up to VDD'),
  (54, 3, 'VDD', 'Supply, 3–5.5 V');

-- By name, because the ids of the companies are not the same in every database.
-- Like in data.user.sql, the Texas Instruments ones go by their datasheet link.
UPDATE component SET brand_id        = (SELECT b.company_id FROM brand b        JOIN company c USING (company_id) WHERE c.name = 'Texas Instruments'),
                     manufacturer_id = (SELECT m.company_id FROM manufacturer m JOIN company c USING (company_id) WHERE c.name = 'Texas Instruments')
WHERE component_id BETWEEN 42 AND 48;

UPDATE component SET brand_id        = (SELECT b.company_id FROM brand b        JOIN company c USING (company_id) WHERE c.name = 'Microchip'),
                     manufacturer_id = (SELECT m.company_id FROM manufacturer m JOIN company c USING (company_id) WHERE c.name = 'Microchip')
WHERE component_id = 49;

UPDATE component SET brand_id        = (SELECT b.company_id FROM brand b        JOIN company c USING (company_id) WHERE c.name = 'Raspberry Pi')
WHERE component_id = 53;

INSERT INTO supplier_component (supplier_id, available_component) VALUES
  (1, 42), (1, 43), (1, 44), (1, 45), (1, 46), (1, 47), (1, 48), (1, 49), (1, 51), (1, 54),
  (2, 33), (2, 34), (2, 35), (2, 36), (2, 37), (2, 38), (2, 39), (2, 40), (2, 41), (2, 56),
  (3, 50), (3, 52), (3, 53), (3, 55), (3, 57), (3, 58), (3, 59), (3, 60), (3, 61), (3, 62),
  (3, 63), (3, 64), (3, 65), (3, 66), (3, 67), (3, 68), (3, 69), (3, 70);

COMMIT;

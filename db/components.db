-- Electro2077 · COMPONENT rows (phase 1 sample data). Prices in BDT.
USE electro2077;

INSERT INTO component
  (component_id, name, price, stock_qty, description, package, datasheet, category_id, alternative_of)
VALUES
  (1,  '10kΩ resistor, ¼ W', 1.00, 2400, 'Carbon film, 5% tolerance. The usual pull-up and pull-down value.', 'Axial THT', NULL, 3, NULL),
  (2,  '220Ω resistor, ¼ W', 1.00, 3100, 'Carbon film, 5% tolerance. Current limiter for a 5 V LED.', 'Axial THT', NULL, 3, NULL),
  (3,  '1kΩ metal film resistor, ¼ W', 2.00, 1800, 'Metal film, 1% tolerance, for dividers and filters where the value matters.', 'Axial THT', NULL, 3, NULL),
  (4,  '10kΩ rotary potentiometer', 25.00, 140, 'Linear taper, 3 pins, panel mount with a 6 mm shaft.', 'Panel mount', NULL, 4, NULL),
  (5,  '100nF ceramic capacitor, 50 V', 2.00, 2000, 'Decoupling capacitor. Put one beside every IC power pin.', 'Radial 2.54 mm', NULL, 6, NULL),
  (6,  '22pF ceramic capacitor, 50 V', 2.00, 900, 'Load capacitor for 16 MHz crystals.', 'Radial 2.54 mm', NULL, 6, NULL),
  (7,  '100µF electrolytic capacitor, 25 V', 5.00, 650, 'Bulk smoothing on power rails. Polarised: mind the stripe.', 'Radial 5 mm', NULL, 7, NULL),
  (8,  '1000µF electrolytic capacitor, 16 V', 15.00, 220, 'Reservoir capacitor for supplies and motor rails.', 'Radial 10 mm', NULL, 7, NULL),
  (9,  'NE555 timer', 12.00, 380, 'Astable or monostable timer. Blinkers, tone generators and delays.', 'DIP-8', 'https://www.ti.com/lit/ds/symlink/ne555.pdf', 9, NULL),
  (10, '74HC595 shift register', 18.00, 260, '8-bit serial-in, parallel-out. Drive 8 LEDs from 3 pins.', 'DIP-16', 'https://www.ti.com/lit/ds/symlink/sn74hc595.pdf', 9, NULL),
  (11, 'LM358 dual op-amp', 15.00, 300, 'Two general-purpose op-amps that run from a single supply.', 'DIP-8', 'https://www.ti.com/lit/ds/symlink/lm358.pdf', 10, NULL),
  (12, 'LM7805 5 V regulator', 20.00, 410, 'Linear regulator, 1.5 A, 7–35 V in. Needs a heatsink above about 0.5 A.', 'TO-220', 'https://www.ti.com/lit/ds/symlink/ua78.pdf', 11, NULL),
  (13, 'AMS1117-3.3 regulator', 12.00, 520, 'Low-dropout 3.3 V linear regulator, 1 A.', 'SOT-223', NULL, 11, NULL),
  (14, 'ATmega328P-PU', 320.00, 85, 'The chip inside an Arduino Uno, in a breadboard-friendly DIP package.', 'DIP-28', NULL, 13, NULL),
  (15, 'Arduino Uno R3 (compatible)', 1150.00, 40, 'ATmega328P board with USB, 14 digital and 6 analog pins.', 'Board', NULL, 13, NULL),
  (16, 'Arduino Nano (compatible)', 520.00, 65, 'The Uno in a breadboard-sized board, with mini-USB.', 'Board', NULL, 13, 15),
  (17, 'ESP32 DevKit V1', 650.00, 55, 'Dual-core Wi-Fi and Bluetooth board, 30 pins.', 'Board', NULL, 14, NULL),
  (18, 'NodeMCU ESP8266', 420.00, 70, 'Single-core Wi-Fi board. Cheaper than the ESP32, no Bluetooth.', 'Board', NULL, 14, 17),
  (19, 'Raspberry Pi Pico', 650.00, 30, 'RP2040 board with two Cortex-M0+ cores. Programs in MicroPython or C.', 'Board', NULL, 15, NULL),
  (20, 'STM32F103C8T6 “Blue Pill”', 480.00, 25, '72 MHz Cortex-M3 board, 64 KB flash.', 'Board', NULL, 15, 19),
  (21, 'DHT22 temperature and humidity sensor', 380.00, 90, '−40 to 80 °C ±0.5 °C, 0–100% RH, on a single data wire.', '4-pin SIP', NULL, 17, NULL),
  (22, 'DHT11 temperature and humidity sensor', 150.00, 160, '0 to 50 °C ±2 °C. Cheaper and less precise than the DHT22.', '4-pin SIP', NULL, 17, 21),
  (23, 'LM35 temperature sensor', 90.00, 120, 'Analog output, 10 mV per °C. No calibration needed.', 'TO-92', 'https://www.ti.com/lit/ds/symlink/lm35.pdf', 17, NULL),
  (24, 'HC-SR04 ultrasonic distance sensor', 120.00, 150, 'Measures 2–400 cm with a trigger pulse and an echo pulse.', 'Module', NULL, 18, NULL),
  (25, 'HC-SR501 PIR motion sensor', 140.00, 75, 'Detects people up to 7 m. Adjustable delay and sensitivity.', 'Module', NULL, 18, NULL),
  (26, 'MPU-6050 accelerometer and gyroscope', 220.00, 8, '6-axis motion sensor on I²C, on a GY-521 breakout board.', 'Module', NULL, 18, NULL),
  (27, 'HC-05 Bluetooth module', 450.00, 40, 'Bluetooth 2.0 serial link. Pairs with phones out of the box.', 'Module', NULL, 20, NULL),
  (28, 'nRF24L01 2.4 GHz transceiver', 160.00, 0, 'Low-power radio link between two boards, up to about 100 m.', 'Module', NULL, 20, NULL),
  (29, '0.96" OLED display, 128×64, I²C', 380.00, 45, 'SSD1306 monochrome display, readable in daylight.', 'Module', NULL, 21, NULL),
  (30, '16×2 LCD with I²C backpack', 330.00, 50, 'Character LCD with blue backlight, wired with 4 pins.', 'Module', NULL, 21, 29),
  (31, 'L298N dual motor driver', 220.00, 60, 'Drives two DC motors or one stepper, up to 2 A per channel.', 'Module', NULL, 22, NULL),
  (32, 'LM2596 buck converter', 150.00, 95, 'Adjustable step-down converter, 4–40 V in, up to 3 A out.', 'Module', NULL, 22, NULL);

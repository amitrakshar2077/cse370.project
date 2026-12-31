-- Electro2077 · phase 1 sample data. Prices in BDT.
USE electro2077;

INSERT INTO category (category_id, name, parent_id) VALUES
  (1,  'Passives', NULL),
  (2,  'Resistors', 1),
  (3,  'Fixed resistors', 2),
  (4,  'Potentiometers', 2),
  (5,  'Capacitors', 1),
  (6,  'Ceramic capacitors', 5),
  (7,  'Electrolytic capacitors', 5),
  (8,  'Integrated circuits', NULL),
  (9,  'Timers and logic', 8),
  (10, 'Amplifiers', 8),
  (11, 'Voltage regulators', 8),
  (12, 'Microcontrollers and boards', NULL),
  (13, 'AVR and Arduino', 12),
  (14, 'ESP Wi-Fi boards', 12),
  (15, 'ARM boards', 12),
  (16, 'Sensors', NULL),
  (17, 'Temperature and humidity', 16),
  (18, 'Distance and motion', 16),
  (19, 'Modules', NULL),
  (20, 'Wireless', 19),
  (21, 'Displays', 19),
  (22, 'Power and motor drivers', 19);

-- Disjoint, total specialization: one subtype row per component.
INSERT INTO resistor (component_id, resistance, tolerance) VALUES
  (1, 10000, 5), (2, 220, 5), (3, 1000, 1), (4, 10000, 20);

INSERT INTO capacitor (component_id, capacitance, voltage) VALUES
  (5, 0.1, 50), (6, 0.000022, 50), (7, 100, 25), (8, 1000, 16);

INSERT INTO ic (component_id, pin_count, ic_family) VALUES
  (9, 8, '555 timer'), (10, 16, '74HC logic'), (11, 8, 'Op-amp'),
  (12, 3, '78xx regulator'), (13, 3, 'LDO regulator');

INSERT INTO microcontroller (component_id, architecture, clock_mhz) VALUES
  (14, 'AVR 8-bit', 20), (15, 'AVR 8-bit', 16), (16, 'AVR 8-bit', 16),
  (17, 'Xtensa LX6 dual-core', 240), (18, 'Xtensa L106', 80),
  (19, 'ARM Cortex-M0+ dual-core', 133), (20, 'ARM Cortex-M3', 72);

INSERT INTO sensor (component_id, sensor_type, op_voltage) VALUES
  (21, 'Temperature and humidity', '3.3–6 V'),
  (22, 'Temperature and humidity', '3.3–5.5 V'),
  (23, 'Temperature', '4–30 V'),
  (24, 'Distance (ultrasonic)', '5 V'),
  (25, 'Motion (PIR)', '4.5–20 V'),
  (26, 'Accelerometer and gyroscope', '3.3–5 V');

INSERT INTO module (component_id, interface, input_voltage) VALUES
  (27, 'UART', '3.6–6 V'), (28, 'SPI', '1.9–3.6 V'),
  (29, 'I²C', '3.3–5 V'), (30, 'I²C', '5 V'),
  (31, 'GPIO and PWM', '5–35 V'), (32, 'None (screw terminals)', '4–40 V');

INSERT INTO pin (component_id, pin_no, label, function) VALUES
  (9, 1, 'GND', 'Ground'),
  (9, 2, 'TRIG', 'Starts a timing cycle when pulled below ⅓ Vcc'),
  (9, 3, 'OUT', 'Output'),
  (9, 4, 'RESET', 'Active-low reset; tie to Vcc if unused'),
  (9, 5, 'CTRL', 'Control voltage; bypass with 10 nF to ground'),
  (9, 6, 'THR', 'Ends the cycle when above ⅔ Vcc'),
  (9, 7, 'DIS', 'Discharges the timing capacitor'),
  (9, 8, 'VCC', 'Supply, 4.5–16 V'),
  (10, 1, 'Q1', 'Parallel output 1'),
  (10, 2, 'Q2', 'Parallel output 2'),
  (10, 3, 'Q3', 'Parallel output 3'),
  (10, 4, 'Q4', 'Parallel output 4'),
  (10, 5, 'Q5', 'Parallel output 5'),
  (10, 6, 'Q6', 'Parallel output 6'),
  (10, 7, 'Q7', 'Parallel output 7'),
  (10, 8, 'GND', 'Ground'),
  (10, 9, 'Q7''', 'Serial out, for chaining another 595'),
  (10, 10, 'SRCLR', 'Active-low shift register clear'),
  (10, 11, 'SRCLK', 'Shift clock'),
  (10, 12, 'RCLK', 'Latch clock: copies the shift register to the outputs'),
  (10, 13, 'OE', 'Active-low output enable'),
  (10, 14, 'SER', 'Serial data in'),
  (10, 15, 'Q0', 'Parallel output 0'),
  (10, 16, 'VCC', 'Supply, 2–6 V'),
  (11, 1, 'OUT1', 'Output of amplifier 1'),
  (11, 2, 'IN1−', 'Inverting input 1'),
  (11, 3, 'IN1+', 'Non-inverting input 1'),
  (11, 4, 'GND', 'Ground or negative supply'),
  (11, 5, 'IN2+', 'Non-inverting input 2'),
  (11, 6, 'IN2−', 'Inverting input 2'),
  (11, 7, 'OUT2', 'Output of amplifier 2'),
  (11, 8, 'VCC', 'Positive supply, 3–32 V'),
  (12, 1, 'IN', 'Input, 7–35 V'),
  (12, 2, 'GND', 'Ground, connected to the tab'),
  (12, 3, 'OUT', 'Regulated 5 V output'),
  (13, 1, 'GND', 'Ground'),
  (13, 2, 'OUT', 'Regulated 3.3 V output, also the tab'),
  (13, 3, 'IN', 'Input, up to 15 V'),
  (21, 1, 'VCC', 'Supply, 3.3–6 V'),
  (21, 2, 'DATA', 'Single-wire data; 10 kΩ pull-up to VCC'),
  (21, 3, 'NC', 'Not connected'),
  (21, 4, 'GND', 'Ground'),
  (23, 1, '+VS', 'Supply, 4–30 V'),
  (23, 2, 'VOUT', '10 mV per °C'),
  (23, 3, 'GND', 'Ground'),
  (24, 1, 'VCC', 'Supply, 5 V'),
  (24, 2, 'TRIG', '10 µs high pulse starts a measurement'),
  (24, 3, 'ECHO', 'High for the round-trip time of the sound'),
  (24, 4, 'GND', 'Ground');

INSERT INTO price_history (component_id, changed_at, old_price, new_price) VALUES
  (9,  '2026-07-10 11:00:00', 10.00, 12.00),
  (17, '2026-06-14 10:30:00', 600.00, 680.00),
  (17, '2026-11-20 16:15:00', 680.00, 650.00),
  (15, '2026-10-02 09:00:00', 1250.00, 1150.00),
  (21, '2026-09-05 14:45:00', 350.00, 380.00),
  (28, '2026-08-01 12:00:00', 140.00, 160.00);

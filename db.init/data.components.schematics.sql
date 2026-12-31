-- Electro2077 · SCHEMATIC rows: a typical circuit for 15 parts.
-- How the text in `drawing` works is explained in src/schematics/drawing.ts.
--
-- It needs the parts from data.components.more.sql, so it runs after that one.
-- A database that already has data can run it too, once:
--   mariadb -u root --default-character-set=utf8mb4 electro2077 < db.init/data.components.schematics.sql
-- If one of the ids is taken there, it stops and adds nothing.
USE electro2077;

START TRANSACTION;

INSERT INTO schematic (schematic_id, component_id, title, note, drawing) VALUES

-- ---------------------------------------------------------------------------
-- Passives
-- ---------------------------------------------------------------------------
(1, 2, 'An LED on an Arduino pin',
'The resistor keeps the current at about 14 mA. Without it, the LED and the pin can break.',
'- tag 4,4 left  Arduino D13
R1 resistor 4,4 right  220 Ω
D1 led 10,4 down  LED
- ground 10,10'),

(2, 4, 'A knob for the Arduino',
'analogRead(A0) gives 0 to 1023, depending on how far the knob is turned.',
'- power 6,4  +5 V
R1 pot 6,10 up:left  10 kΩ
- ground 6,10
- tag 15,7 right  Arduino A0
wire R1.w 15,7'),

-- ---------------------------------------------------------------------------
-- Timers and logic
-- ---------------------------------------------------------------------------
(3, 9, 'A blinking LED',
'On for 1.4 seconds, off for 0.7. A smaller C1 blinks faster. The time for one blink is 0.7 × (R1 + 2 × R2) × C1.',
'- power 10,4  +5 V
U1 part 18,8 14x12 left:7,6,2,,5 right:,,3 top:,8,,4 bottom:,,1  NE555
R1 resistor 10,4 down:left  10 kΩ
R2 resistor 10,10 down:left  10 kΩ
C1 polar 10,16 down:left  100 µF
C2 capacitor 16,18 down:left  10 nF
R3 resistor 36,14 right  220 Ω
D1 led 42,14 down  LED
- ground 30,24
wire 10,4 26,4 U1.4
wire 22,4 U1.8
wire 10,10 U1.7
wire U1.6 14,~ ~,16 10,16
wire U1.2 14,~
wire U1.3 R3.a
wire C1.b ~,24 42,~ D1.b
wire U1.1 ~,24'),

(4, 10, 'Eight LEDs from three Arduino pins',
'shiftOut() sends 8 bits, one for each LED. LED 2 to 8 are wired like the first one, each with its own 220 Ω resistor. For more LEDs, connect Q7'' to SER of the next chip.',
'U1 part 20,4 14x24 left:14,11,12,,10,,13 right:15,,,1,2,3,4,5,6,7,9 top:,,16 bottom:,,8  74HC595
- tag 12,6 left  Arduino D11
- tag 12,8 left  Arduino D12
- tag 12,10 left  Arduino D8
- power 14,14  +5 V
- ground 16,18
- power 26,2  +5 V
- ground 26,30
R1 resistor 38,6 right  220 Ω
D1 led 46,6 right  LED
- ground 54,6
- tag 38,12 right  LED 2
- tag 38,14 right  LED 3
- tag 38,16 right  LED 4
- tag 38,18 right  LED 5
- tag 38,20 right  LED 6
- tag 38,22 right  LED 7
- tag 38,24 right  LED 8
wire U1.14 12,~
wire U1.11 12,~
wire U1.12 12,~
wire U1.10 14,~
wire U1.13 16,~
wire U1.15 R1.a
wire R1.b D1.a
wire D1.b 54,~
wire U1.1 38,~
wire U1.2 38,~
wire U1.3 38,~
wire U1.4 38,~
wire U1.5 38,~
wire U1.6 38,~
wire U1.7 38,~'),

-- ---------------------------------------------------------------------------
-- Amplifiers
-- ---------------------------------------------------------------------------
(5, 11, 'Makes a small signal 11 times bigger',
'The gain is 1 + R2 / R1. With 5 V the output only gets up to about 3.5 V. The second amplifier isn’t used, and this is how to leave it quiet.',
'- tag 8,6 left  Input
U1 part 20,4 14x14 left:3,,2,,5,6 right:1,,,,,7 top:,,8 bottom:,,4  LM358
R1 resistor 14,10 down:left  1 kΩ
R2 resistor 23,-4 right  10 kΩ
- power 26,2  +5 V
- ground 14,16
- ground 16,20
- ground 26,20
- tag 46,6 right  Output
wire 8,6 U1.3
wire U1.2 14,~ ~,-4 R2.a
wire R2.b 40,~ ~,6
wire U1.1 46,~
wire U1.5 16,~ ~,20
wire U1.6 ~,24 36,~ U1.7'),

(6, 44, 'A small speaker amplifier',
'C1 sets the gain to 200. Without C1 it’s 20, which is enough for a phone. The speaker has 8 Ω.',
'- tag 4,5 left  Audio in
U1 part 20,6 16x10 left:3,,2 right:,5 top:,1,,,8,,6 bottom:,,4,,,7  LM386
R1 pot 10,11 up:left  10 kΩ
C1 polar 24,2 right  10 µF
C2 polar 32,18 down  10 µF
R2 resistor 40,10 down  10 Ω
C4 capacitor 40,16 down  47 nF
C3 polar 45,10 right  1000 µF
LS1 speaker 56,10 down  8 Ω
- power 34,4  +9 V
- ground 22,24
wire 4,5 R1.b
wire R1.w U1.3
wire U1.2 16,~ ~,24
wire U1.1 C1.a
wire U1.8 C1.b
wire U1.5 C3.a
wire C3.b LS1.a
wire R1.a ~,24 56,~ LS1.b
wire U1.4 ~,24
wire C4.b ~,24'),

-- ---------------------------------------------------------------------------
-- Voltage regulators
-- ---------------------------------------------------------------------------
(7, 12, '5 V from a 9 V supply',
'The input has to be at least 7 V. It gets hot with more than about 0.5 A, then it needs a heatsink.',
'- power 6,6  +9 V
U1 part 18,4 12x6 left:1 right:3 bottom:,,2  LM7805
C1 polar 9,6 down  100 µF
C2 capacitor 36,6 down  100 nF
- ground 24,12
- tag 44,6 right  +5 V out
wire 6,6 U1.1
wire U1.3 44,~
wire C1.b C2.b'),

(8, 13, '3.3 V from a 5 V supply',
'For an ESP8266, an nRF24L01 and other 3.3 V parts. It needs C2, or its output isn’t steady.',
'- power 6,6  +5 V
U1 part 16,4 16x6 left:3 right:2 bottom:,,,1  AMS1117
C1 polar 9,6 down  10 µF
C2 polar 36,6 down  100 µF
- ground 24,12
- tag 44,6 right  +3.3 V out
wire 6,6 U1.3
wire U1.2 44,~
wire C1.b C2.b'),

(9, 46, 'About 7 V from a 12 V supply',
'The output is 1.25 V × (1 + R2 / R1). With another R2 you get another voltage, and with a potentiometer you can turn it.',
'- power 6,6  +12 V
U1 part 18,4 12x6 left:3 right:2 bottom:,,1  LM317
C1 capacitor 9,6 down  100 nF
R1 resistor 36,6 down  220 Ω
R2 resistor 36,12 down  1 kΩ
C2 polar 44,6 down  1 µF
- ground 24,18
- tag 51,6 right  7 V out
wire 6,6 U1.3
wire U1.2 51,~
wire U1.1 R1.b
wire C1.b ~,18 44,~ C2.b'),

-- ---------------------------------------------------------------------------
-- Memory
-- ---------------------------------------------------------------------------
(10, 49, 'Extra memory for an Arduino Uno',
'Its I²C address is 0x50, because A0, A1 and A2 are at ground.',
'- power 26,2  +5 V
U1 part 20,6 12x12 left:1,2,3,,7 right:,6,,5 top:,,8 bottom:,,4  24LC256
R1 resistor 38,2 down  4.7 kΩ
R2 resistor 46,2 down  4.7 kΩ
- ground 26,22
- tag 55,10 right  Arduino A5 (SCL)
- tag 55,14 right  Arduino A4 (SDA)
wire U1.8 26,2 R2.a
wire U1.6 55,~
wire U1.5 55,~
wire R1.b ~,10
wire R2.b ~,14
wire U1.1 16,~ ~,22 26,~ U1.4
wire U1.2 16,~
wire U1.3 16,~
wire U1.7 16,~'),

-- ---------------------------------------------------------------------------
-- Sensors
-- ---------------------------------------------------------------------------
(11, 21, 'On an Arduino',
'R1 pulls the data wire up when nobody is talking. Ask it at most once every 2 seconds.',
'- power 18,4  +5 V
U1 part 10,8 16x8 right:,2,3 top:,,,1 bottom:,,,4  DHT22
R1 resistor 32,4 down  10 kΩ
- ground 18,18
- tag 41,12 right  Arduino D2
wire U1.1 18,4 R1.a
wire U1.2 41,~
wire R1.b ~,12'),

(12, 23, 'On an Arduino',
'10 mV per °C, so 0.25 V means 25 °C.',
'- power 18,6  +5 V
U1 part 12,8 12x8 right:,2 top:,,1 bottom:,,3  LM35
- ground 18,18
- tag 31,12 right  Arduino A0
wire U1.2 31,~'),

(13, 24, 'On an Arduino',
'The distance in cm is the time on ECHO, in microseconds, divided by 58. ECHO gives 5 V, so a 3.3 V board needs two resistors in between.',
'- power 18,6  +5 V
U1 part 12,8 14x8 right:2,,3 top:,,1 bottom:,,4  HC-SR04
- ground 18,18
- tag 33,10 right  Arduino D9
- tag 33,14 right  Arduino D10
wire U1.2 33,~
wire U1.3 33,~'),

(14, 54, 'On an Arduino',
'More of them can go on the same three wires, and they still need only one R1.',
'- power 18,4  +5 V
U1 part 12,8 12x8 right:,2 top:,,3 bottom:,,1  DS18B20
R1 resistor 32,4 down  4.7 kΩ
- ground 18,18
- tag 41,12 right  Arduino D2
wire U1.3 18,4 R1.a
wire U1.2 41,~
wire R1.b ~,12'),

(15, 56, 'How bright is it?',
'In more light its resistance falls, and analogRead(A0) gives a higher number.',
'- power 6,2  +5 V
R1 ldr 6,2 down:left  LDR
R2 resistor 6,8 down:left  10 kΩ
- ground 6,14
- tag 14,8 right  Arduino A0
wire 6,8 14,8');


INSERT INTO schematic_part (schematic_id, ref, component_id) VALUES
  (3, 'R1', 1), (3, 'R2', 1), (3, 'R3', 2), (3, 'C1', 7), (3, 'C2', 36),
  (4, 'R1', 2),
  (5, 'R1', 3), (5, 'R2', 1),
  (6, 'R1', 4), (6, 'C1', 37), (6, 'C2', 37), (6, 'C3', 8),
  (7, 'C1', 7), (7, 'C2', 5),
  (8, 'C1', 37), (8, 'C2', 7),
  (9, 'R1', 2), (9, 'R2', 3), (9, 'C1', 5), (9, 'C2', 41),
  (10, 'R1', 33), (10, 'R2', 33),
  (11, 'R1', 1),
  (14, 'R1', 33),
  (15, 'R2', 1);

COMMIT;

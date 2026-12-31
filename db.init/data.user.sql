-- Electro2077 · phase 2 sample data: users, suppliers, restocks, reviews, orders, tutorials, projects.
-- The passwords here are placeholders that never match, because this file is public (/code, GitHub).
-- scripts/db.reset.mjs replaces them with the hash of DEMO_PASSWORD from .env (see README).
USE electro2077;

INSERT INTO users (user_id, first_name, last_name, username, email, password, joined_at) VALUES
  (1, 'Nusrat',   'Jahan',     'nusrat',   'nusrat.jahan@example.com',     'demo-account-no-login', '2026-03-14 10:20:00'),
  (2, 'Tanvir',   'Ahmed',     'tanvir',   'tanvir.ahmed@example.com',     'demo-account-no-login', '2026-05-02 16:05:00'),
  (3, 'Mahmudul', 'Hasan',     'mahmudul', 'mahmudul.hasan@example.com',   'demo-account-no-login', '2026-08-19 09:40:00'),
  (4, 'Rafi',     'Chowdhury', 'rafi',     'rafi.chowdhury@example.com',   'demo-account-no-login', '2026-01-10 09:00:00'),
  (5, 'Sadia',    'Islam',     'sadia',    'sadia.islam@example.com',      'demo-account-no-login', '2026-01-10 09:05:00');

-- Made up: no phone company in Bangladesh uses numbers that start with 010.
INSERT INTO user_phone (user_id, phone) VALUES
  (1, '+8801000000101'),
  (1, '+8801000000102'),
  (2, '+8801000000201'),
  (4, '+8801000000401'),
  (5, '+8801000000501');

-- Overlapping specialization: Sadia is staff and a customer, Mahmudul a customer and an educator, Rafi staff and an educator.
INSERT INTO customer (user_id, reward_points, street, area, district) VALUES
  (1, 120, '12 Green Road',  'Dhanmondi', 'Dhaka'),
  (2, 45,  '7 Station Road', 'Agrabad',   'Chattogram'),
  (3, 0,   NULL,             NULL,        NULL),
  (5, 10,  '3 Lake Drive',   'Uttara',    'Dhaka');

INSERT INTO staff (user_id, role) VALUES
  (4, 'Store manager'),
  (5, 'Inventory clerk');

INSERT INTO educator (user_id, bio, expertise) VALUES
  (3, 'Teaches beginners to build with Arduino, one small circuit at a time.', 'Arduino and sensors'),
  (4, NULL, 'Power supplies');

-- Suppliers, then brands. A company can be more than one thing, so the three tables below say what each one is.
INSERT INTO company (company_id, name) VALUES
  (1,  'Rahim Electronics'),
  (2,  'Nilkhet Parts Hub'),
  (3,  'Shenzhen Direct Trading'),
  (4,  'AOSONG'),
  (5,  'Arduino'),
  (6,  'Espressif'),
  (7,  'Microchip'),
  (8,  'Raspberry Pi'),
  (9,  'STMicroelectronics'),
  (10, 'Texas Instruments'),
  (11, 'Vishay'),
  (12, 'Yageo');

INSERT INTO supplier (supplier_id, phone) VALUES
  (1, '+8801711000101'),
  (2, '+8801811000202'),
  (3, '+8675500000303');

INSERT INTO brand (company_id) VALUES (4), (5), (6), (7), (8), (9), (10), (11), (12);

-- Without Arduino, Espressif and Raspberry Pi: they design their products, and other companies' factories make them.
INSERT INTO manufacturer (company_id) VALUES (4), (7), (9), (10), (11), (12);

INSERT INTO supplier_brand (supplier_id, brand_id) VALUES
  (1, 5), (1, 10), (1, 9),
  (2, 12), (2, 11),
  (3, 6), (3, 8), (3, 4);

-- Only the parts where we can tell. The Texas Instruments ones go by their datasheet link.
-- The compatible boards, the modules and the resistors and capacitors have no brand on file.
UPDATE component SET brand_id = 10, manufacturer_id = 10   WHERE component_id IN (9, 10, 11, 12, 23);
UPDATE component SET brand_id = 7,  manufacturer_id = 7    WHERE component_id = 14;
UPDATE component SET brand_id = 8,  manufacturer_id = NULL WHERE component_id = 19;
UPDATE component SET brand_id = 4,  manufacturer_id = 4    WHERE component_id IN (21, 22);

INSERT INTO supplier_component (supplier_id, available_component) VALUES
  (1, 9), (1, 10), (1, 11), (1, 12), (1, 13), (1, 14), (1, 15), (1, 16), (1, 20),
  (2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 6), (2, 7), (2, 8),
  (3, 16), (3, 17), (3, 18), (3, 19), (3, 21), (3, 22), (3, 23), (3, 24), (3, 25),
  (3, 26), (3, 27), (3, 28), (3, 29), (3, 30), (3, 31), (3, 32);

-- Past deliveries. component.stock_qty in data.components.sql is already the current stock,
-- so these rows are history only.
INSERT INTO restock (component_id, supplier_id, restock_date, staff_id, quantity) VALUES
  (15, 1, '2026-10-05 11:00:00', 4, 50),
  (17, 3, '2026-10-12 14:30:00', 4, 60),
  (26, 3, '2026-11-02 10:15:00', 5, 20),
  (28, 3, '2026-11-18 09:50:00', 5, 40),
  (1,  2, '2026-11-25 12:00:00', 4, 2000),
  (9,  1, '2026-12-03 15:20:00', 5, 300),
  (21, 3, '2026-12-10 13:00:00', 4, 100);

INSERT INTO review (customer_id, component_id, rating, comment) VALUES
  (1, 17, 5, 'Flashed it over USB in minutes and the Wi-Fi range is good.'),
  (2, 17, 4, 'Works well. The pin labels are tiny, so keep the pinout open next to you.'),
  (1, 15, 4, 'Clone board that behaves like the original. Headers came soldered straight.'),
  (3, 15, 3, 'Fine for learning, but I had to install a driver before my PC saw it.'),
  (2, 24, 5, 'Accurate enough for a distance meter. Needs a full 5 V.'),
  (3, 21, 4, 'Slower than the DHT11, but the readings are much steadier.'),
  (1, 9,  5, 'Classic NE555, exactly as described.'),
  (2, 26, 3, 'Works once the I²C pull-up resistors are fitted. The listing could mention that.');

-- Discount codes. The last one has expired, but order 2 used it in time and keeps its discount.
INSERT INTO voucher (code, discount, expiry) VALUES
  ('WELCOME10', 10.00, '2027-12-31'),
  ('LAB25',     25.00, '2027-06-30'),
  ('MONSOON15', 15.00, '2026-09-30');

-- Past orders. Like the restocks above they are history only: component.stock_qty is already current.
-- unit_price is what the part cost on that date (see price_history in data.sql), not what it costs now.
INSERT INTO orders (order_id, order_date, status, ship_to, customer_id, voucher_code) VALUES
  (1, '2026-05-20 18:10:00', 'delivered', '7 Station Road, Agrabad, Chattogram', 2, NULL),
  (2, '2026-09-12 11:25:00', 'delivered', '12 Green Road, Dhanmondi, Dhaka',     1, 'MONSOON15'),
  (3, '2026-10-15 20:40:00', 'delivered', '12 Green Road, Dhanmondi, Dhaka',     1, NULL),
  (4, '2026-11-06 13:05:00', 'cancelled', '7 Station Road, Agrabad, Chattogram', 2, NULL),
  (5, '2026-12-22 16:30:00', 'shipped',   '3 Lake Drive, Uttara, Dhaka',         5, NULL),
  (6, '2026-12-28 09:15:00', 'pending',   '12 Green Road, Dhanmondi, Dhaka',     1, NULL);

INSERT INTO order_item (order_id, component_id, quantity, unit_price) VALUES
  (1, 17, 2,  600.00),
  (1, 24, 1,  120.00),
  (2, 17, 1,  680.00),
  (2, 21, 2,  380.00),
  (2, 1,  20, 1.00),
  (3, 15, 1,  1150.00),
  (3, 9,  5,  12.00),
  (4, 26, 1,  220.00),
  (5, 18, 1,  420.00),
  (5, 2,  10, 1.00),
  (6, 17, 1,  650.00),
  (6, 24, 2,  120.00);

-- Order 4 was cancelled before it was paid or sent. Cash (5 and 6) is paid on delivery.
-- amount is the parts, less the voucher, plus the delivery charge below.
INSERT INTO transaction (txn_id, method, amount, paid_at, order_id) VALUES
  (1, 'bkash', 1400.00, '2026-05-20 18:10:00', 1),
  (2, 'card',  1301.00, '2026-09-12 11:25:00', 2),
  (3, 'nagad', 1280.00, '2026-10-15 20:40:00', 3),
  (4, 'cash',  490.00,  NULL,                  5),
  (5, 'cash',  970.00,  NULL,                  6);

INSERT INTO shipment (tracking_no, courier, delivery_charge, order_id) VALUES
  ('E77-4C1B70D9A2', 'pathao',    80.00, 1),
  ('E77-91FE05A3C8', 'steadfast', 60.00, 2),
  ('E77-D27A8840BE', 'redx',      70.00, 3),
  ('E77-06B9E3F15D', 'steadfast', 60.00, 5),
  ('E77-A85D12C76F', 'pathao',    80.00, 6);

INSERT INTO tutorial (tutorial_id, title, content, video_url, educator_id) VALUES
  (1, 'Measure distance with an HC-SR04', 'Connect VCC to 5 V, GND to GND, Trig to pin 9 and Echo to pin 10. Hold Trig high for 10 µs, then time how long Echo stays high. Divide the microseconds by 58 to get centimetres.', 'https://www.youtube.com/watch?v=mtE9avJ0POk', 3),
  (2, 'Show the temperature on an LCD', 'Connect the DHT11 data pin to pin 2, with a 10 kΩ resistor from data to 5 V. The LCD needs 5 V, GND, SDA on A4 and SCL on A5. Read the sensor once every two seconds and print the value.', 'https://www.youtube.com/watch?v=k1kzuJtZQKs', 3),
  (3, 'A steady 5 V from a 9 V supply', 'Hold the LM7805 with its label facing you: the pins are input, ground and output. Put a 100 nF capacitor from input to ground and another from output to ground, both close to the chip.', 'https://www.youtube.com/watch?v=9KXN69eXzj8', 4),
  (4, 'Light up when someone walks in', 'The HC-SR501 sees moving body heat. Its output goes high when someone moves in front of it, and the Arduino turns on its own small light.

You also need: three jumper wires and a USB cable.

1. Read the pin names printed on the sensor. Their order differs between makers, and some hide them under the white dome, which pulls off.
2. Connect VCC to 5 V, GND to GND and OUT to pin 2.
3. In setup(), write: pinMode(2, INPUT); pinMode(LED_BUILTIN, OUTPUT);
4. In loop(), write: digitalWrite(LED_BUILTIN, digitalRead(2));
5. Upload it, then leave the sensor alone for a minute. It gives false alarms while it warms up.
6. Walk past. The light marked L on the board turns on.

The two orange knobs set how far it sees and how long the output stays high. Start with the time knob at its lowest, which is a few seconds.

If the light never goes off, keep still or point the sensor at a wall: every new movement can restart the timer.', 'https://www.youtube.com/watch?v=ZC_sEW3_694', 3),
  (5, 'Blink an LED with an NE555', 'No code this time. The NE555 fills and empties a capacitor again and again, and its output switches each time.

You also need: an LED, a breadboard, jumper wires and a 5 V supply.

Turn the chip so the notch is on the left. Pin 1 is then at the bottom left, and the numbers run anticlockwise.

1. Connect pins 8 and 4 to 5 V, and pin 1 to ground.
2. Put the 1 kΩ resistor between 5 V and pin 7.
3. Put a 10 kΩ resistor between pin 7 and pin 6.
4. Join pin 6 to pin 2.
5. Put the 100 µF capacitor from pin 2 to ground, with its striped side to ground.
6. Put the 100 nF capacitor from pin 5 to ground. It keeps the timing steady.
7. Connect pin 3 to the 220 Ω resistor, the resistor to the long leg of the LED, and the short leg to ground.
8. Turn on the power. The LED blinks about 40 times a minute.

To change the speed, use this: seconds per blink = 0.693 × (R1 + 2 × R2) × C. Here that is 0.693 × 21,000 Ω × 0.0001 F, about 1.5 seconds. A 10 µF capacitor would make it ten times faster.', 'https://www.youtube.com/watch?v=gTn_HmzXYLo', 3),
  (6, 'Eight LEDs from three pins', 'Eight LEDs would normally use eight Arduino pins. The 74HC595 takes the eight values one after another on a single wire, then shows them all at once.

You also need: eight LEDs, a breadboard and jumper wires.

1. Connect pins 16 and 10 of the chip to 5 V, and pins 8 and 13 to GND.
2. Put the 100 nF capacitor between pin 16 and GND, close to the chip.
3. Connect chip pin 14 (data) to Arduino pin 11, chip pin 11 (shift clock) to pin 12, and chip pin 12 (latch) to pin 8.
4. The outputs are chip pin 15, then pins 1 to 7. Give each one its own 1 kΩ resistor, then an LED, then GND. The short leg of the LED goes to GND.
5. Above setup(), write: byte n = 0;
6. In setup(), make pins 8, 11 and 12 outputs with pinMode().
7. In loop(), write these five lines:

digitalWrite(8, LOW);
shiftOut(11, 12, MSBFIRST, n);
digitalWrite(8, HIGH);
n++;
delay(300);

The LEDs now count from 0 to 255 in binary, and start again.

Use 1 kΩ here, not 220 Ω. With 220 Ω, all eight LEDs together would draw more than the 70 mA the chip is rated for.', 'https://www.youtube.com/watch?v=mTISUi4cefA', 3),
  (7, 'Read a DHT22 with an ESP32', 'Read the temperature and humidity of a room, and see them on your computer.

You also need: a breadboard, jumper wires and a USB cable that carries data.

1. Hold the DHT22 with its grille facing you. The pins are 1 to 4 from left to right.
2. Connect pin 1 to 3V3, pin 2 to GPIO 5 (D5) and pin 4 to GND. Leave pin 3 empty.
3. Put the 10 kΩ resistor between pin 2 and 3V3. Use 3V3, not 5 V: the ESP32 pins are not made for 5 V.
4. In the Arduino IDE, install the “esp32” boards by Espressif, then the “DHT sensor library” by Adafruit. Say yes when it offers to install what the library depends on.
5. At the top of the sketch, write these two lines:

#include <DHT.h>
DHT dht(5, DHT22);

6. In setup(), write: Serial.begin(115200); dht.begin();
7. In loop(), write these three lines:

delay(2000);
Serial.println(dht.readTemperature());
Serial.println(dht.readHumidity());

8. Upload it and open the Serial Monitor at 115200 baud. A new pair of numbers comes every two seconds: °C, then % humidity.

If it prints “nan”, the board can’t hear the sensor. Check the resistor and the data wire first. If the upload hangs on “Connecting…”, hold the BOOT button until it starts.', 'https://www.youtube.com/watch?v=sJ12QFqOTnY', 3),
  (8, 'Set an LM2596 to 5 V', 'The LM2596 turns a higher voltage into a lower one and wastes much less as heat than an LM7805. It does not arrive set to 5 V, so set it before you connect anything you care about.

You also need: a multimeter, a small screwdriver, wires and a DC supply of 9 to 12 V.

1. Leave the output empty. Connect the supply’s plus to IN+ and its minus to IN−. Check twice, because swapping them can destroy the module.
2. Set the multimeter to DC volts. Put the red probe on OUT+ and the black one on OUT−.
3. Turn on the supply.
4. Turn the small brass screw on the blue part slowly and watch the meter. On most modules, anticlockwise lowers the voltage. It can take ten turns or more before anything changes.
5. Stop at 5.0 V.
6. Turn off the supply, connect your circuit to OUT+ and OUT−, and turn it on again.
7. Measure once more with the circuit running.

The input must stay about 2 V above the output, so a 5 V supply can’t give you 5 V out.

To power an Arduino Uno this way, connect OUT+ to its 5V pin and OUT− to GND, and don’t plug in the USB cable at the same time. The 5V pin skips the board’s own regulator, so measure first.', 'https://www.youtube.com/watch?v=EgqTNtNmJHo', 4);

INSERT INTO tutorial_components (tutorial_id, component_id, quantity) VALUES
  (1, 15, 1), (1, 24, 1),
  (2, 1, 1), (2, 15, 1), (2, 22, 1), (2, 30, 1),
  (3, 5, 2), (3, 12, 1),
  (4, 15, 1), (4, 25, 1),
  (5, 1, 1), (5, 2, 1), (5, 3, 1), (5, 5, 1), (5, 7, 1), (5, 9, 1),
  (6, 3, 8), (6, 5, 1), (6, 10, 1), (6, 15, 1),
  (7, 1, 1), (7, 17, 1), (7, 21, 1),
  (8, 32, 1);

-- Rough prices from Bangladeshi shops, December 2026. The small screwdriver, AA battery, battery clip and Mini USB cable are guesses.
INSERT INTO tutorial_components_extra (tutorial_id, item, quantity, est_price) VALUES
  (1, 'Breadboard', 1, 150), (1, 'Jumper wires, set of 40', 1, 100), (1, 'USB cable, type A to B', 1, 150),
  (2, 'Breadboard', 1, 150), (2, 'Jumper wires, set of 40', 1, 100), (2, 'USB cable, type A to B', 1, 150),
  (3, 'Breadboard', 1, 150), (3, 'Jumper wires, set of 40', 1, 100), (3, '9 V battery with a clip', 1, 80),
  (4, 'Jumper wires, set of 40', 1, 100), (4, 'USB cable, type A to B', 1, 150),
  (5, 'Breadboard', 1, 150), (5, 'Jumper wires, set of 40', 1, 100), (5, 'LED', 1, 2), (5, '5 V adapter', 1, 200),
  (6, 'Breadboard', 1, 150), (6, 'Jumper wires, set of 40', 1, 100), (6, 'USB cable, type A to B', 1, 150), (6, 'LED', 8, 2),
  (7, 'Breadboard', 1, 150), (7, 'Jumper wires, set of 40', 1, 100), (7, 'Micro USB data cable', 1, 100),
  (8, 'Multimeter', 1, 250), (8, 'Small screwdriver', 1, 100), (8, 'Wires', 1, 40), (8, '12 V adapter', 1, 200);

INSERT INTO project (project_id, title, difficulty, circuit_diagram, based_on) VALUES
  (1, 'Parking distance helper', 'Easy', NULL, NULL),
  (2, 'Room weather display', 'Easy', NULL, NULL),
  (3, 'Wi-Fi weather station', 'Medium', NULL, 2),
  (4, 'Corridor light bar', 'Medium', NULL, NULL),
  (5, 'Obstacle-avoiding robot car', 'Hard', NULL, 1),
  (6, 'Battery LED flasher', 'Easy', NULL, NULL);

INSERT INTO project_step (project_id, step_no, step) VALUES
  (1, 1, 'Connect the HC-SR04: VCC to 5 V, GND to GND, Trig to pin 9 and Echo to pin 10.'),
  (1, 2, 'Connect the green, yellow and red LEDs to pins 5, 6 and 7. Each one gets its own 220 Ω resistor, and its short leg goes to GND.'),
  (1, 3, 'Measure ten times a second: hold Trig high for 10 µs, time how long Echo stays high, and divide the microseconds by 58 to get centimetres.'),
  (1, 4, 'Light the green LED above 100 cm, the yellow one from 30 to 100 cm and the red one below 30 cm. pulseIn() answers 0 when no echo comes back, so count 0 as far away.'),
  (1, 5, 'Fix the sensor to the wall at bumper height, facing the car. Test it with a cardboard box before you trust it with a car.'),
  (2, 1, 'Connect the DHT11 to 5 V and GND, and its data pin to pin 2. Put the 10 kΩ resistor from data to 5 V.'),
  (2, 2, 'Connect the LCD to 5 V and GND, SDA to A4 and SCL to A5.'),
  (2, 3, 'In the Arduino IDE, install the “DHT sensor library” by Adafruit and the “LiquidCrystal I2C” library.'),
  (2, 4, 'Read the sensor once every two seconds. Print the temperature on the first line and the humidity on the second.'),
  (2, 5, 'If the screen lights up but shows no text, turn the small blue screw on its back. If that changes nothing, try address 0x3F instead of 0x27.'),
  (3, 1, 'Connect the DHT22: pin 1 to 3V3, pin 2 to GPIO 5 and pin 4 to GND. Put the 10 kΩ resistor from pin 2 to 3V3.'),
  (3, 2, 'Connect the OLED: VCC to 3V3, GND to GND, SDA to GPIO 21 and SCL to GPIO 22.'),
  (3, 3, 'Start from the code of the room weather display. Change the sensor to DHT22 on pin 5, and the screen to the “Adafruit SSD1306” library at address 0x3C.'),
  (3, 4, 'Join your Wi-Fi with WiFi.begin(), and print WiFi.localIP() to the Serial Monitor.'),
  (3, 5, 'Use the WebServer library on port 80 to send the two readings as a small web page.'),
  (3, 6, 'Open the printed address in the browser of a phone on the same Wi-Fi.'),
  (4, 1, 'Connect the HC-SR501: VCC to 5 V, GND to GND and OUT to pin 2.'),
  (4, 2, 'Wire the 74HC595 and the eight LEDs as in the tutorial “Eight LEDs from three pins”. The pin numbers on the Nano are the same as on the Uno.'),
  (4, 3, 'When pin 2 goes high, send 255 with shiftOut(), so that all eight LEDs turn on.'),
  (4, 4, 'Remember the time of the last movement with millis(), and send 0 when 30 seconds have passed. Don’t use delay() for this: the board would miss new movement.'),
  (4, 5, 'Turn the sensor’s own time knob to its lowest, so that your code decides how long the light stays on.'),
  (5, 1, 'Before you connect anything else, connect the batteries to the LM2596 and set its output to 5.0 V, as in the tutorial “Set an LM2596 to 5 V”.'),
  (5, 2, 'Switch the batteries off. Connect their plus to the 12 V terminal of the L298N as well, and join every ground: batteries, LM2596, L298N and Arduino.'),
  (5, 3, 'Connect OUT+ of the LM2596 to the 5V pin of the Arduino. Pull this wire out whenever you plug in the USB cable.'),
  (5, 4, 'Connect one motor to OUT1 and OUT2, the other to OUT3 and OUT4. Take the jumpers off ENA and ENB, and leave the 5 V jumper on.'),
  (5, 5, 'Connect ENA to pin 5, ENB to pin 6, and IN1 to IN4 to pins 7, 8, 11 and 12. The HC-SR04 stays on pins 9 and 10, as in the parking distance helper.'),
  (5, 6, 'Lift the wheels off the table and run each motor with analogWrite() at 150. Don’t go higher: these motors are made for 6 V. If a wheel turns the wrong way, swap its two wires.'),
  (5, 7, 'Drive forward and keep measuring. When something is closer than 25 cm, stop, go back for half a second, turn and measure again.'),
  (6, 1, 'Hold the LM7805 with its label facing you: the pins are input, ground and output. Connect the battery’s plus to the input and its minus to ground.'),
  (6, 2, 'Put one 100 nF capacitor from input to ground and another from output to ground, both close to the chip.'),
  (6, 3, 'Build the circuit from the tutorial “Blink an LED with an NE555” on the 5 V output. The third 100 nF capacitor goes to pin 5 of the NE555.'),
  (6, 4, 'Connect the battery. The LED blinks about 40 times a minute.'),
  (6, 5, 'Unplug the battery when you are done. The regulator uses a little power even while the LED is off.');

INSERT INTO project_tool (project_id, tool, quantity, est_price, reusable) VALUES
  (1, 'Breadboard', 1, 150, FALSE),
  (1, 'Jumper wires, set of 40', 1, 100, FALSE),
  (1, 'USB cable, type A to B', 1, 150, TRUE),
  (1, 'LED (one green, one yellow, one red)', 3, 2, FALSE),
  (2, 'Breadboard', 1, 150, FALSE),
  (2, 'Jumper wires, set of 40', 1, 100, FALSE),
  (2, 'USB cable, type A to B', 1, 150, TRUE),
  (3, 'Breadboard', 1, 150, FALSE),
  (3, 'Jumper wires, set of 40', 1, 100, FALSE),
  (3, 'Micro USB data cable', 1, 100, TRUE),
  (3, '2.4 GHz Wi-Fi network', 1, NULL, TRUE),
  (4, 'Breadboard', 1, 150, FALSE),
  (4, 'Jumper wires, set of 40', 1, 100, FALSE),
  (4, 'Mini USB cable', 1, 100, TRUE),
  (4, 'White LED', 8, 2, FALSE),
  (5, 'Jumper wires, set of 40', 1, 100, FALSE),
  (5, 'USB cable, type A to B', 1, 150, TRUE),
  (5, 'Car chassis with two 6 V gear motors', 1, 480, FALSE),
  (5, 'Holder for six AA batteries, with a switch', 1, 60, FALSE),
  (5, 'AA battery', 6, 25, FALSE),
  (5, 'Multimeter', 1, 250, TRUE),
  (5, 'Small screwdriver', 1, 100, TRUE),
  (6, 'Breadboard', 1, 150, FALSE),
  (6, 'Jumper wires, set of 40', 1, 100, FALSE),
  (6, '9 V battery with a clip', 1, 80, FALSE),
  (6, 'LED', 1, 2, FALSE);

INSERT INTO requires (project_id, component_id, quantity) VALUES
  (1, 15, 1), (1, 24, 1), (1, 2, 3),
  (2, 15, 1), (2, 22, 1), (2, 1, 1), (2, 30, 1),
  (3, 17, 1), (3, 21, 1), (3, 1, 1), (3, 29, 1),
  (4, 16, 1), (4, 25, 1), (4, 10, 1), (4, 3, 8), (4, 5, 1),
  (5, 15, 1), (5, 24, 1), (5, 31, 1), (5, 32, 1),
  (6, 12, 1), (6, 5, 3), (6, 9, 1), (6, 1, 1), (6, 2, 1), (6, 3, 1), (6, 7, 1);

INSERT INTO tutorial_featured_in (tutorial_id, project_id) VALUES
  (1, 1), (1, 5), (2, 2), (2, 3), (3, 6), (4, 4), (5, 6), (6, 4), (7, 3), (8, 5);

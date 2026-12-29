---
title: Entities
part: The design
---
From page 1 of the EER diagram. The first attribute is the key, unless noted.

| Entity | Attributes |
| :-- | :-- |
| **User** | `user_id`, name (first, last), email, password, joined_at, phone *(many)* |
| **Component** | `component_id`, name, price, stock_qty, description, package, datasheet, images *(many)* |
| **Category** | `category_id`, name |
| **Supplier** | `supplier_id`, name, phone, brands *(many)*, available components *(many)* |
| **Cart** | `cart_id`, created_at |
| **Order** | `order_id`, order_date, status, ship_to, order_total *(derived)* |
| **Voucher** | `code`, discount, expiry |
| **Transaction** | `txn_id`, method, amount, paid_at |
| **Shipment** | `tracking_no`, courier, delivery_charge |
| **Project** | `project_id`, title, difficulty, circuit_diagram, steps *(many)*, tools needed *(many)*, total_cost *(derived)* |
| **Tutorial** | `tutorial_id`, title, content, video_url |

### Two specializations

1. **User**: total and *overlapping*. Everyone has at least one role, and can have several.
   - **Customer:** reward_points, address (street, area, district)
   - **Staff:** role
   - **Educator:** bio, expertise
2. **Component**: total and *disjoint*. Every part is exactly one kind.
   - **Resistor:** resistance, tolerance
   - **Capacitor:** capacitance, voltage
   - **IC:** pin_count, ic_family
   - **Microcontroller:** architecture, clock_mhz
   - **Sensor:** sensor_type, op_voltage
   - **Module:** interface, input_voltage

### Two weak entities

Both belong to a component and have only a partial key of their own:

- **Pin:** `pin_no` (partial key), label, function
- **PriceHistory:** `changed_at` (partial key), old_price, new_price

// The relational schema of Electro2077, from page 2 of "370 - 26fa - Section12 - EER + Schema.pdf" and in its order.
// To add a table or a column, write it here; everything moves to make room. How it works is in schema.ts.
import { fk, key, schema } from './schema';

const note = 'multivalued attribute';

export default schema({
  People: { pen: 'orchid', tables: {
    User: { columns: [key('user_id'), 'first_name', 'last_name', 'email', 'password', 'joined_at'] },
    User_phone: { note, columns: [key(fk('user_id', 'User')), key('phone')] },
    Customer: { pen: 'violet', lane: 2, columns: [key(fk('user_id', 'User')), 'reward_points', 'street', 'area', 'district'] },
    Staff: { pen: 'slate', columns: [key(fk('user_id', 'User')), 'role'] },
    Educator: { pen: 'clay', columns: [key(fk('user_id', 'User')), 'bio', 'expertise'] },
  } },

  Tutorials: { pen: 'green', tables: {
    Tutorial: { columns: [key('tutorial_id'), 'title', 'content', 'video_url', fk('educator_id', 'Educator', { side: 'right' })] },
    Component_needed: { columns: [key(fk('tutorial_id', 'Tutorial')), key(fk('component_id', 'Component'))] },
    Features: { columns: [key(fk('tutorial_id', 'Tutorial')), key(fk('project_id', 'Project'))] },
  } },

  Projects: { pen: 'lime', tables: {
    Project: { columns: [key('project_id'), 'title', 'difficulty', 'circuit_diagram', fk('based_on', 'Project')] },
    Project_step: { note, columns: [key(fk('project_id', 'Project')), key('step')] },
    Project_tool: { note, columns: [key(fk('project_id', 'Project')), key('tool')] },
    Requires: { columns: [key(fk('project_id', 'Project')), key(fk('component_id', 'Component')), 'quantity'] },
  } },

  Suppliers: { pen: 'gold', tables: {
    Supplier: { columns: [key('supplier_id'), 'name', 'phone'] },
    Supplier_brand: { note, columns: [key(fk('supplier_id', 'Supplier')), key('brand')] },
    Supplier_component: { note, columns: [key(fk('supplier_id', 'Supplier')), key('available_component')] },
    Restock: { columns: [key(fk('component_id', 'Component')), key(fk('supplier_id', 'Supplier', { out: 'top' })), key('restock_date'), fk('staff_id', 'Staff', { side: 'right', out: 'top' }), 'quantity'] },
  } },

  'Cart and reviews': { pen: 'pink', tables: {
    Cart: { columns: [key('cart_id'), 'created_at', fk('customer_id', 'Customer', { out: 'top' })] },
    Cart_item: { columns: [key(fk('cart_id', 'Cart')), key(fk('component_id', 'Component')), 'quantity'] },
    Review: { columns: [key(fk('customer_id', 'Customer')), key(fk('component_id', 'Component')), 'rating', 'comment'] },
  } },

  Orders: { pen: 'orange', tables: {
    Voucher: { pen: 'red', columns: [key('code'), 'discount', 'expiry'] },
    Order: { columns: [key('order_id'), 'order_date', 'status', 'ship_to', fk('customer_id', 'Customer', { out: 'top' }), fk('voucher_code', 'Voucher', { side: 'right' })] },
    Transaction: { columns: [key('txn_id'), 'method', 'amount', 'paid_at', fk('order_id', 'Order', { side: 'right' })] },
    Shipment: { columns: [key('tracking_no'), 'courier', 'delivery_charge', fk('order_id', 'Order', { side: 'right' })] },
    Order_item: { columns: [key(fk('order_id', 'Order')), key(fk('component_id', 'Component')), 'quantity', 'unit_price'] },
  } },

  Components: { pen: 'teal', tables: {
    Category: { pen: 'olive', columns: [key('category_id'), 'name', fk('parent_id', 'Category')] },
    Component: { lane: 1, columns: [key('component_id'), 'name', 'price', 'stock_qty', 'description', 'package', 'datasheet', fk('category_id', 'Category', { side: 'over' }), fk('alternative_of', 'Component')] },
    Component_image: { note, columns: [key(fk('component_id', 'Component')), key('image')] },
    Resistor: { pen: 'blue', columns: [key(fk('component_id', 'Component')), 'resistance', 'tolerance'] },
    Capacitor: { pen: 'blue', columns: [key(fk('component_id', 'Component')), 'capacitance', 'voltage'] },
    IC: { pen: 'blue', columns: [key(fk('component_id', 'Component')), 'pin_count', 'ic_family'] },
    Microcontroller: { pen: 'blue', columns: [key(fk('component_id', 'Component')), 'architecture', 'clock_mhz'] },
    Sensor: { pen: 'blue', columns: [key(fk('component_id', 'Component')), 'sensor_type', 'op_voltage'] },
    Module: { pen: 'blue', columns: [key(fk('component_id', 'Component')), 'interface', 'input_voltage'] },
    Pin: { columns: [key(fk('component_id', 'Component')), key('pin_no'), 'label', 'function'] },
    Price_history: { columns: [key(fk('component_id', 'Component')), key('changed_at'), 'old_price', 'new_price'] },
  } },
});

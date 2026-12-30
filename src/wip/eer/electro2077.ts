// The EER diagram of Electro2077, from "370 - 26fa - Section12 - EER + Schema.pdf" and laid out like it.
// To add something: give it a name and a place (x to the right, y down). How it works is in eer.ts.
import { composite, derived, eer, key, multi, partial } from './eer';

export default eer({
  size: [2930, 2154],
  legend: [70, 60],

  groups: {
    People: { pen: 'orchid', box: [1060, 24, 850, 704] },
    Orders: { pen: 'orange', box: [60, 1000, 838, 740] },
    Learning: { pen: 'lime', box: [2090, 416, 800, 674] },
    Details: { pen: 'teal', box: [1780, 1226, 850, 586], label: 'right' },
    'Component types': { pen: 'blue', box: [710, 1836, 1540, 288] },
  },

  entities: {
    User: { at: [1480, 50], pen: 'orchid', attributes: [key('user_id'), composite('Name', 'first_name', 'last_name'), 'password', 'email', multi('Phone'), 'joined_at'] },
    Customer: { at: [1200, 490], pen: 'orchid', attributes: ['reward_points', composite('Address', 'street', 'area', 'district')] },
    Staff: { at: [1480, 490], pen: 'orchid', attributes: ['role'] },
    Educator: { at: [1760, 490], pen: 'orchid', attributes: ['bio', 'expertise'] },

    Cart: { at: [980, 770], pen: 'pink', attributes: [key('cart_id'), 'created_at'] },
    Supplier: { at: [1840, 744], pen: 'gold', attributes: [key('supplier_id'), 'name', 'phone', multi('Brands'), multi('Available_components')] },

    Tutorial: { at: [2235, 490], pen: 'lime', attributes: [key('tutorial_id'), 'title', 'content', 'video_url'] },
    Project: { at: [2560, 780], pen: 'lime', attributes: [key('project_id'), 'title', 'difficulty', multi('Steps'), 'circuit_diagram', multi('Tools_needed'), derived('total_cost')] },

    Order: { at: [780, 1106], pen: 'orange', attributes: [key('order_id'), 'order_date', 'status', derived('order_total'), 'ship_to'] },
    Voucher: { at: [200, 1080], pen: 'orange', attributes: [key('code'), 'discount', 'expiry'] },
    Transaction: { at: [200, 1290], pen: 'orange', attributes: [key('txn_id'), 'method', 'amount', 'paid_at'] },
    Shipment: { at: [780, 1550], pen: 'orange', attributes: [key('tracking_no'), 'courier', 'delivery_charge'] },

    Component: { at: [1480, 1120], pen: 'teal', width: 380, columns: 2, attributes: [key('component_id'), 'name', 'price', 'stock_qty', 'description', 'package', multi('Images'), 'datasheet'] },
    Pin: { at: [2160, 1248], pen: 'teal', weak: true, attributes: [partial('pin_no'), 'label', 'function'] },
    PriceHistory: { at: [2160, 1436], pen: 'teal', weak: true, attributes: [partial('changed_at'), 'old_price', 'new_price'] },
    Category: { at: [2160, 1662], pen: 'teal', attributes: [key('category_id'), 'name'] },

    Resistor: { at: [850, 1970], pen: 'blue', attributes: ['resistance', 'tolerance'] },
    Capacitor: { at: [1090, 1970], pen: 'blue', attributes: ['capacitance', 'voltage'] },
    IC: { at: [1330, 1970], pen: 'blue', attributes: ['pin_count', 'ic_family'] },
    Microcontroller: { at: [1604, 1970], pen: 'blue', attributes: ['architecture', 'clock_mhz'] },
    Sensor: { at: [1878, 1970], pen: 'blue', attributes: ['sensor_type', 'op_voltage'] },
    Module: { at: [2118, 1970], pen: 'blue', attributes: ['interface', 'input_voltage'] },
  },

  specialisations: [
    { of: 'User', into: ['Customer', 'Staff', 'Educator'], at: [1480, 412], kind: 'overlapping', total: true },
    { of: 'Component', into: ['Resistor', 'Capacitor', 'IC', 'Microcontroller', 'Sensor', 'Module'], at: [1480, 1886], kind: 'disjoint', total: true },
  ],

  relationships: {
    places: { at: [780, 540], links: [['Customer', '1'], ['Order', 'n', { total: true }]] },
    has: { at: [980, 654], links: [['Customer', '1'], ['Cart', '1', { total: true }]] },
    added_to: { at: [980, 984], links: [['Cart', 'm'], ['Component', 'n', { from: 'top', shift: -130 }]], attributes: ['quantity'] },
    reviews: { at: [1200, 806], links: [['Customer', 'm'], ['Component', 'n', { from: 'top', shift: -65, bend: 952 }]], attributes: ['rating', 'comment'], attributesAt: [44, 50] },
    restocks: { at: [1480, 850], links: [['Staff', '1'], ['Supplier', '1'], ['Component', 'n']], attributes: ['quantity', 'restock_date'], attributesAt: [44, -114] },

    writes: { at: [1995, 556], links: [['Educator', '1'], ['Tutorial', 'n', { total: true }]] },
    features: { at: [2560, 570], links: [['Tutorial', 'm'], ['Project', 'n']] },
    covers: { at: [2235, 1000], links: [['Tutorial', 'm'], ['Component', 'n', { from: 'top', shift: 65 }]] },
    based_on: { at: [2790, 918], links: [['Project', '1', { from: 'right', shift: -90 }], ['Project', 'n', { from: 'right', shift: 90 }]] },
    requires: { at: [2560, 1182], links: [['Project', 'm', { total: true }], ['Component', 'n']], attributes: ['quantity'], attributesAt: [90, -14] },

    contains: { at: [1090, 1214], links: [['Order', 'm', { total: true }], ['Component', 'n']], attributes: ['quantity', 'unit_price'] },
    discounted_by: { at: [480, 1160], links: [['Order', 'n'], ['Voucher', '1']] },
    paid_by: { at: [480, 1384], links: [['Order', '1', { from: 'left', shift: 70, bend: 600 }], ['Transaction', '1', { total: true }]] },
    shipped_via: { at: [780, 1434], links: [['Order', '1'], ['Shipment', '1', { total: true }]] },

    has_alternatives: { at: [1880, 1076], links: [['Component', 'n', { from: 'top', shift: 130 }], ['Component', '1', { from: 'right', shift: -80 }]] },
    has_pin: { at: [1885, 1328], identifying: true, links: [['Component', '1', { from: 'right', shift: 8 }], ['Pin', 'n', { total: true }]] },
    price_log: { at: [1885, 1516], identifying: true, links: [['Component', '1', { from: 'right', shift: 50, bend: 1744 }], ['PriceHistory', 'n', { total: true }]] },
    belongs_to: { at: [1885, 1727], links: [['Component', 'n', { from: 'bottom', shift: 120, total: true }], ['Category', '1']] },
    subcategory_of: { at: [2470, 1727], links: [['Category', '1', { from: 'top', into: 'top' }], ['Category', 'n']] },
  },
});

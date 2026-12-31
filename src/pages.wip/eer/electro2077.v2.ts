// V2 of the EER diagram: V1 (electro2077.ts, the one we promised) plus everything we built that it doesn't have.
// What is new is marked: added('...') for an attribute, added: true for the rest. It follows the tables in db.init/.
// To add something: give it a name and a place (x to the right, y down). How it works is in eer.ts.
import { added, composite, derived, eer, key, multi, partial } from './eer';

export default eer({
  size: [4040, 2650],
  legend: [2480, 60],

  groups: {
    Support: { pen: 'gray', box: [160, 24, 1180, 456] },
    People: { pen: 'orchid', box: [1360, 24, 1080, 770] },
    Companies: { pen: 'gold', box: [2080, 810, 1060, 454], label: 'right' },
    Learning: { pen: 'lime', box: [3190, 416, 800, 850] },
    Orders: { pen: 'orange', box: [360, 1490, 838, 740] },
    Details: { pen: 'teal', box: [2180, 1716, 850, 586], label: 'right' },
    'Component types': { pen: 'blue', box: [1110, 2326, 1540, 288] },
  },

  entities: {
    User: { at: [1880, 50], pen: 'orchid', attributes: [key('user_id'), composite('Name', 'first_name', 'last_name'), added('username'), 'password', 'email', multi('Phone'), 'joined_at'] },
    Session: { at: [2320, 60], pen: 'orchid', added: true, attributes: [key('token_hash'), 'expires_at'] },
    Customer: { at: [1530, 520], pen: 'orchid', attributes: ['reward_points', added(derived('wallet_balance')), composite('Address', 'street', 'area', 'district')] },
    Staff: { at: [1880, 520], pen: 'orchid', attributes: ['role'] },
    Educator: { at: [2160, 520], pen: 'orchid', attributes: ['bio', 'expertise'] },

    Ticket: { at: [1220, 60], pen: 'gray', added: true, attributes: [key('ticket_id'), 'kind', 'message', 'status', 'created_at', 'closed_at'] },
    Message: { at: [760, 60], pen: 'gray', added: true, attributes: [key('message_id'), 'body', 'sent_at'] },
    File: { at: [290, 100], pen: 'gray', added: true, attributes: [key('file_id'), 'name', 'type', 'size', 'content'] },

    WalletEntry: { at: [630, 540], pen: 'pink', added: true, attributes: [key('entry_id'), 'amount', 'source', 'created_at'] },
    Cart: { at: [1310, 790], pen: 'pink', attributes: [key('cart_id'), 'created_at'] },

    Company: { at: [2710, 830], pen: 'gold', added: true, attributes: [key('company_id'), 'name'] },
    Supplier: { at: [2230, 1110], pen: 'gold', attributes: ['phone', multi('Available_components')] },
    Brand: { at: [2710, 1110], pen: 'gold', added: true },
    Manufacturer: { at: [3000, 1110], pen: 'gold', added: true },

    Tutorial: { at: [3335, 490], pen: 'lime', attributes: [key('tutorial_id'), 'title', 'content', 'video_url', added(multi('Extra_items', added('item'), added('quantity'), added('est_price')))] },
    Project: { at: [3660, 780], pen: 'lime', attributes: [key('project_id'), 'title', 'difficulty', multi('Steps', 'step', added('step_no')), 'circuit_diagram', multi('Tools_needed', 'tool', added('quantity'), added('est_price'), added('reusable')), derived('total_cost')] },

    Order: { at: [1080, 1596], pen: 'orange', attributes: [key('order_id'), 'order_date', 'status', derived('order_total'), 'ship_to'] },
    Voucher: { at: [500, 1570], pen: 'orange', attributes: [key('code'), 'discount', 'expiry'] },
    Transaction: { at: [500, 1780], pen: 'orange', attributes: [key('txn_id'), 'method', 'amount', 'paid_at'] },
    Shipment: { at: [1080, 2040], pen: 'orange', attributes: [key('tracking_no'), 'courier', 'delivery_charge'] },

    Component: { at: [1880, 1610], pen: 'teal', width: 440, columns: 2, attributes: [key('component_id'), 'name', 'price', 'stock_qty', 'description', 'package', multi('Images'), 'datasheet'] },
    Schematic: { at: [1390, 2010], pen: 'teal', added: true, attributes: [key('schematic_id'), 'title', 'note', 'drawing'] },
    Pin: { at: [2560, 1738], pen: 'teal', weak: true, attributes: [partial('pin_no'), 'label', 'function'] },
    PriceHistory: { at: [2560, 1926], pen: 'teal', weak: true, attributes: [partial('changed_at'), 'old_price', 'new_price'] },
    Category: { at: [2560, 2152], pen: 'teal', attributes: [key('category_id'), 'name'] },

    Resistor: { at: [1250, 2460], pen: 'blue', attributes: ['resistance', 'tolerance'] },
    Capacitor: { at: [1490, 2460], pen: 'blue', attributes: ['capacitance', 'voltage'] },
    IC: { at: [1730, 2460], pen: 'blue', attributes: ['pin_count', 'ic_family'] },
    Microcontroller: { at: [2004, 2460], pen: 'blue', attributes: ['architecture', 'clock_mhz'] },
    Sensor: { at: [2278, 2460], pen: 'blue', attributes: ['sensor_type', 'op_voltage'] },
    Module: { at: [2518, 2460], pen: 'blue', attributes: ['interface', 'input_voltage'] },
  },

  specialisations: [
    { of: 'User', into: ['Customer', 'Staff', 'Educator'], at: [1880, 446], kind: 'overlapping', total: true },
    { of: 'Company', into: ['Supplier', 'Brand', 'Manufacturer'], at: [2710, 1026], kind: 'overlapping', total: true, added: true },
    { of: 'Component', into: ['Resistor', 'Capacitor', 'IC', 'Microcontroller', 'Sensor', 'Module'], at: [1880, 2376], kind: 'disjoint', total: true },
  ],

  relationships: {
    logs_in: { at: [2095, 127], added: true, links: [['User', '1'], ['Session', 'n', { total: true }]] },

    opens: { at: [1250, 430], added: true, links: [['Customer', '1', { from: 'left', shift: -102 }], ['Ticket', 'n', { total: true }]] },
    answers: { at: [1690, 185], added: true, links: [['Staff', '1', { from: 'left' }], ['Ticket', 'n']] },
    belongs: { at: [990, 141], added: true, links: [['Ticket', '1'], ['Message', 'n', { total: true }]] },
    sends: { at: [760, 372], added: true, links: [['User', '1'], ['Message', 'n', { total: true }]] },
    attached: { at: [525, 141], added: true, links: [['Message', '1'], ['File', 'n']] },
    proof_for: { at: [525, 290], added: true, links: [['Ticket', '1'], ['File', 'n', { total: true }]] },
    refunds: { at: [1150, 1200], added: true, links: [['Ticket', '1'], ['Order', '1']] },

    wallet_of: { at: [890, 640], added: true, links: [['Customer', '1'], ['WalletEntry', 'n', { total: true }]] },
    pays_or_refunds: { at: [630, 1000], added: true, links: [['WalletEntry', 'n'], ['Order', '1', { from: 'top', shift: -60 }]] },

    places: { at: [1060, 580], links: [['Customer', '1'], ['Order', 'n', { total: true }]] },
    has: { at: [1310, 695], links: [['Customer', '1'], ['Cart', '1', { total: true }]] },
    added_to: { at: [1310, 1075], links: [['Cart', 'm'], ['Component', 'n', { from: 'top', shift: -175 }]], attributes: ['quantity'] },
    reviews: { at: [1530, 890], links: [['Customer', 'm'], ['Component', 'n', { from: 'top', shift: -105, bend: 1036 }]], attributes: ['rating', 'comment'], attributesAt: [44, 50] },
    restocks: { at: [1880, 1137], links: [['Staff', '1'], ['Supplier', '1'], ['Component', 'n']], attributes: ['quantity', 'restock_date'], attributesAt: [44, -114] },

    sells: { at: [2480, 1137], added: true, links: [['Supplier', 'm'], ['Brand', 'n']] },
    branded: { at: [2710, 1320], added: true, links: [['Brand', '1'], ['Component', 'n', { from: 'top', shift: 50 }]] },
    makes: { at: [3000, 1410], added: true, links: [['Manufacturer', '1'], ['Component', 'n', { from: 'top', shift: 95 }]] },

    writes: { at: [2800, 587], links: [['Educator', '1'], ['Tutorial', 'n', { total: true }]] },
    features: { at: [3660, 570], links: [['Tutorial', 'm'], ['Project', 'n']] },
    covers: { at: [3335, 1495], links: [['Tutorial', 'm'], ['Component', 'n', { from: 'top', shift: 140 }]], attributes: [added('quantity')] },
    based_on: { at: [3890, 1006], links: [['Project', '1', { from: 'right', shift: -90 }], ['Project', 'n', { from: 'right', shift: 90 }]] },
    requires: { at: [3660, 1672], links: [['Project', 'm', { total: true }], ['Component', 'n']], attributes: ['quantity'], attributesAt: [90, -14] },

    contains: { at: [1400, 1704], links: [['Order', 'm', { total: true }], ['Component', 'n']], attributes: ['quantity', 'unit_price'] },
    discounted_by: { at: [780, 1650], links: [['Order', 'n'], ['Voucher', '1']] },
    paid_by: { at: [780, 1874], links: [['Order', '1', { from: 'left', shift: 70, bend: 900 }], ['Transaction', '1', { total: true }]] },
    shipped_via: { at: [1080, 1924], links: [['Order', '1'], ['Shipment', '1', { total: true }]] },

    has_alternatives: { at: [2300, 1566], links: [['Component', 'n', { from: 'top', shift: 185 }], ['Component', '1', { from: 'right', shift: -80 }]] },
    shown_in: { at: [1580, 1890], added: true, links: [['Component', '1', { from: 'left', shift: 70 }], ['Schematic', 'n', { from: 'top', into: 'left', total: true }]] },
    uses: { at: [1700, 2087], added: true, links: [['Schematic', 'm'], ['Component', 'n', { from: 'bottom', shift: -180 }]], attributes: ['ref'] },
    has_pin: { at: [2285, 1818], identifying: true, links: [['Component', '1', { from: 'right', shift: 8 }], ['Pin', 'n', { total: true }]] },
    price_log: { at: [2285, 2006], identifying: true, links: [['Component', '1', { from: 'right', shift: 50, bend: 2150 }], ['PriceHistory', 'n', { total: true }]] },
    belongs_to: { at: [2285, 2217], links: [['Component', 'n', { from: 'bottom', shift: 120, total: true }], ['Category', '1']] },
    subcategory_of: { at: [2870, 2217], links: [['Category', '1', { from: 'top', into: 'top' }], ['Category', 'n']] },
  },
});

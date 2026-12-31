






import type { DB_TPartRow }   from '../sql.queries';        // import "type" ==> only the declarations. Keep it a type, this file also runs in the browser

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  FORMAT:  from values to what people read             │
 * └───────────────────────────────────────────────────────┘
 *
 *      taka(1250)      ==>  ৳1,250
 *      ohms(4700)      ==>  4.7 kΩ
 *      farads(0.1)     ==>  100 nF
 *      stars(4)        ==>  ★★★★☆
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type FORMAT_TStockLevel = 'out' | 'low' | 'ok';

export type FORMAT_TStock = {
    level: FORMAT_TStockLevel;
    text:  string;
};

export type FORMAT_TSpec = [label: string, value: string];

type FORMAT_TRefused = {
    stock_qty: number;
    inCart:    number;
};




// ══════════════════════════════════════════════
// MARK: - Numbers

/* At most 4 digits that matter, and no zeros at the end. */
function trim(n: number): string { return Number(n.toPrecision(4)).toString(); }

/* ৳1,250 or ৳12.50. Never ৳12.5 */
export function taka(n: number): string
{
    const has_paisa: boolean = Math.round(n * 100) % 100 !== 0;

    return '৳' + n.toLocaleString('en-IN', {
        minimumFractionDigits: has_paisa ? 2 : 0,
        maximumFractionDigits: 2,
    });
}

export function ohms(n: number): string
{
    if (n >= 1e6) return `${trim(n / 1e6)} MΩ`;
    if (n >= 1e3) return `${trim(n / 1e3)} kΩ`;
    return               `${trim(n)} Ω`;
}

/* The database keeps capacitance in microfarads. */
export function farads(uF: number): string
{
    if (uF >= 1)     return `${trim(uF)} µF`;
    if (uF >= 0.001) return `${trim(uF * 1e3)} nF`;
    return                  `${trim(uF * 1e6)} pF`;
}

/* 4  ==>  ★★★★☆ */
export function stars(n: number): string
{
    const full: number = Math.max(0, Math.min(5, Math.round(n)));

    return '★'.repeat(full) + '☆'.repeat(5 - full);
}




// ══════════════════════════════════════════════
// MARK: - Parts

// The ! says "this is not null". Every kind has its own two columns filled in, see DB_TPartRow.

/* The one thing a buyer compares first. */
export function keySpec(part: DB_TPartRow): string
{
    switch (part.kind) {
        case 'Resistor':         return `${ohms(part.resistance!)}, ±${trim(part.tolerance!)}%`;
        case 'Capacitor':        return `${farads(part.capacitance!)}, ${trim(part.voltage!)} V`;
        case 'IC':               return `${part.ic_family}, ${part.pin_count} pins`;
        case 'Microcontroller':  return `${part.architecture}, ${trim(part.clock_mhz!)} MHz`;
        case 'Sensor':           return `${part.sensor_type}, ${part.op_voltage}`;
        case 'Module':           return `${part.interface}, ${part.input_voltage}`;
        default:                 return '';
    }
}

/* The same two columns, for the table on the part's page. */
export function specRows(part: DB_TPartRow): FORMAT_TSpec[]
{
    switch (part.kind) {
        case 'Resistor':         return [['Resistance',   ohms(part.resistance!)],     ['Tolerance',         `±${trim(part.tolerance!)}%`]];
        case 'Capacitor':        return [['Capacitance',  farads(part.capacitance!)],  ['Rated voltage',     `${trim(part.voltage!)} V`]];
        case 'IC':               return [['IC family',    part.ic_family!],            ['Pin count',         String(part.pin_count)]];
        case 'Microcontroller':  return [['Architecture', part.architecture!],         ['Clock',             `${trim(part.clock_mhz!)} MHz`]];
        case 'Sensor':           return [['Senses',       part.sensor_type!],          ['Operating voltage', part.op_voltage!]];
        case 'Module':           return [['Interface',    part.interface!],            ['Input voltage',     part.input_voltage!]];
        default:                 return [];
    }
}

/* One value of one of those columns, for the filters:  '25.0' of voltage  ==>  '25 V or more' */
export function specChoice(column: string, value: string): string
{
    switch (column) {
        case 'resistance':       return ohms(Number(value));
        case 'capacitance':      return farads(Number(value));
        case 'tolerance':        return `±${trim(Number(value))}% or better`;
        case 'voltage':          return `${trim(Number(value))} V or more`;
        case 'clock_mhz':        return `${trim(Number(value))} MHz or more`;
        case 'pin_count':        return `${value} pins`;
        default:                 return value;
    }
}

export function stock(qty: number): FORMAT_TStock
{
    if (qty <= 0) return { level: 'out', text: 'Out of stock' };
    if (qty < 10) return { level: 'low', text: `Only ${qty} left` };
    return               { level: 'ok',  text: `${qty.toLocaleString('en-IN')} in stock` };
}

/* Why a part couldn't go into the cart. */
export function cartRefusal(refused: FORMAT_TRefused): string
{
    if (refused.stock_qty <= 0) return 'This part is out of stock.';
    if (refused.inCart > 0)     return `Only ${refused.stock_qty} in stock, and ${refused.inCart} already in your cart.`;
    return                             `Only ${refused.stock_qty} in stock.`;
}




// ══════════════════════════════════════════════
// MARK: - Phone numbers and dates

/* "+8801712345678"  ==>  "+880 1712-345678". Numbers from other countries stay the same. */
export function phoneText(phone: string): string
{
    return phone.replace(/^\+880(1\d{3})(\d{6})$/, '+880 $1-$2');
}

/* "2026-12-31 18:30:00"  ==>  "31 Dec 2026" */
export function date(text: string): string
{
    return new Date(text.replace(' ', 'T')).toLocaleDateString('en-GB', {
        day:   'numeric',
        month: 'short',
        year:  'numeric',
    });
}

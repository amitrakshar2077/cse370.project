import type { DB_TPartRow } from '../queries';

const trim = (n: number) => Number(n.toPrecision(4)).toString();

export function taka(n: number) {
  const fractional = Math.round(n * 100) % 100 !== 0;
  return '৳' + n.toLocaleString('en-IN', {
    minimumFractionDigits: fractional ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function ohms(n: number) {
  if (n >= 1e6) return `${trim(n / 1e6)} MΩ`;
  if (n >= 1e3) return `${trim(n / 1e3)} kΩ`;
  return `${trim(n)} Ω`;
}

// Capacitance is stored in microfarads.
export function farads(uF: number) {
  if (uF >= 1) return `${trim(uF)} µF`;
  if (uF >= 0.001) return `${trim(uF * 1e3)} nF`;
  return `${trim(uF * 1e6)} pF`;
}

/** The one spec a buyer compares first, per subtype. */
export function keySpec(p: DB_TPartRow): string {
  switch (p.kind) {
    case 'Resistor':
      return `${ohms(p.resistance!)}, ±${trim(p.tolerance!)}%`;
    case 'Capacitor':
      return `${farads(p.capacitance!)}, ${trim(p.voltage!)} V`;
    case 'IC':
      return `${p.ic_family}, ${p.pin_count} pins`;
    case 'Microcontroller':
      return `${p.architecture}, ${trim(p.clock_mhz!)} MHz`;
    case 'Sensor':
      return `${p.sensor_type}, ${p.op_voltage}`;
    case 'Module':
      return `${p.interface}, ${p.input_voltage}`;
    default:
      return '';
  }
}

/** Subtype attributes as label/value pairs, using the column names' meaning. */
export function specRows(p: DB_TPartRow): [string, string][] {
  switch (p.kind) {
    case 'Resistor':
      return [['Resistance', ohms(p.resistance!)], ['Tolerance', `±${trim(p.tolerance!)}%`]];
    case 'Capacitor':
      return [['Capacitance', farads(p.capacitance!)], ['Rated voltage', `${trim(p.voltage!)} V`]];
    case 'IC':
      return [['IC family', p.ic_family!], ['Pin count', String(p.pin_count)]];
    case 'Microcontroller':
      return [['Architecture', p.architecture!], ['Clock', `${trim(p.clock_mhz!)} MHz`]];
    case 'Sensor':
      return [['Senses', p.sensor_type!], ['Operating voltage', p.op_voltage!]];
    case 'Module':
      return [['Interface', p.interface!], ['Input voltage', p.input_voltage!]];
    default:
      return [];
  }
}

export type StockLevel = 'out' | 'low' | 'ok';

export function stock(qty: number): { level: StockLevel; text: string } {
  if (qty <= 0) return { level: 'out', text: 'Out of stock' };
  if (qty < 10) return { level: 'low', text: `Only ${qty} left` };
  return { level: 'ok', text: `${qty.toLocaleString('en-IN')} in stock` };
}

/** Why a part couldn't go into the cart. */
export function cartRefusal({ stock_qty, inCart }: { stock_qty: number; inCart: number }) {
  if (stock_qty <= 0) return 'This part is out of stock.';
  return `Only ${stock_qty} in stock${inCart > 0 ? `, and ${inCart} already in your cart` : ''}.`;
}

/** "+8801712345678" -> "+880 1712-345678". Other numbers stay as they are. */
export const phoneText = (phone: string) => phone.replace(/^\+880(1\d{3})(\d{6})$/, '+880 $1-$2');

export function date(s: string) {
  return new Date(s.replace(' ', 'T')).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** 4 -> "★★★★☆" */
export function stars(n: number) {
  const whole = Math.max(0, Math.min(5, Math.round(n)));
  return '★'.repeat(whole) + '☆'.repeat(5 - whole);
}

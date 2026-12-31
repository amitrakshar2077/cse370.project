import type { DB_TPartRow, DB_TPin }  from '../sql.queries';                // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { SCHEM_TSide }           from './drawing';
import { farads, ohms }               from '../lib/format';






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SYMBOL:  one part on its own                         │
 * └───────────────────────────────────────────────────────┘
 *
 * Nobody has to draw these. symbol_make() writes the text of the drawing, from what the database knows about the part:
 *
 *      a resistor      ==>     - resistor 0,0 right  10 kΩ
 *      an NE555        ==>     - part 0,0 14x12 left:5,4,6,2 right:7,3 top:,,8 bottom:,,1  NE555
 *
 * drawing.ts explains that text. Every chip and sensor that gets its rows in PIN also gets a symbol.
 *
 *
 * Which pin goes to which side?
 *
 * Its name says it. The supply is on top, ground at the bottom, what comes out is on the right, and everything else on the left.
 */


// ══════════════════════════════════════════════
// MARK: - Pins

const IS_SUPPLY: RegExp = /^(VCC|VDD|\+?VS)$/;
const IS_GROUND: RegExp = /^(GND|ADJ)$/;                    // ADJ is where the ground pin is on other regulators
const IS_OUTPUT: RegExp = /^(V?OUT\d*|Q\d.*|DIS|ECHO|DATA|DQ|SDA|SCL|NC|BYPASS|GAIN)$/;

const LETTER: number = 0.8;                                 // how wide a letter is, in steps

function side_of(pin: DB_TPin): SCHEM_TSide
{
    if (IS_SUPPLY.test(pin.label)) return 'top';
    if (IS_GROUND.test(pin.label)) return 'bottom';
    if (IS_OUTPUT.test(pin.label)) return 'right';
    return                                'left';
}

/* Q0, Q1, Q2 ... also when Q0 is pin 15 */
function by_label(one: DB_TPin, other: DB_TPin): number { return one.label.localeCompare(other.label, 'en', { numeric: true }); }

function pins_of(pins: DB_TPin[], side: SCHEM_TSide): DB_TPin[]
{
    return pins.filter((pin: DB_TPin) => side_of(pin) === side).sort(by_label);
}

function longest_label(pins: DB_TPin[]): number { return Math.max(0, ...pins.map((pin: DB_TPin) => pin.label.length)); }

/* ' left:5,4,6',  '' ==> no pins there. "empty" is how many places stay free before the first one. */
function side_text(side: SCHEM_TSide, pins: DB_TPin[], empty: number): string
{
    if (pins.length === 0) return '';
    return ` ${side}:${','.repeat(empty)}${pins.map((pin: DB_TPin) => pin.pin_no).join(',')}`;
}

function box_text(part: DB_TPartRow, pins: DB_TPin[]): string
{
    const left:   DB_TPin[] = pins_of(pins, 'left');
    const right:  DB_TPin[] = pins_of(pins, 'right');
    const top:    DB_TPin[] = pins_of(pins, 'top');
    const bottom: DB_TPin[] = pins_of(pins, 'bottom');

    const name:   string    = part.name.split(' ')[0];                                      // 'NE555 timer'  ==>  'NE555'
    const letters: number   = name.length + 2 * longest_label([...left, ...right]) + 3;     // the name is in the middle, so both sides need the same room
    const lowest:  number   = (top.length > 0 && bottom.length > 0) ? 8 : 6;                // three texts below each other, or two

    // In fours, so that a single pin can be in the middle: its place is a multiple of 2
    const width:  number    = 4 * Math.ceil(letters * LETTER / 4);
    const height: number    = Math.max(lowest, 2 * Math.max(left.length, right.length) + 2);
    const middle: number    = width / 4 - 1;
    const rows:   number    = height / 2 - 1;                                               // places on the left and on the right

    return `- part 0,0 ${width}x${height}`
         + side_text('left',   left,   Math.floor((rows - left.length)  / 2))
         + side_text('right',  right,  Math.floor((rows - right.length) / 2))
         + side_text('top',    top,    middle)
         + side_text('bottom', bottom, middle)
         + `  ${name}`;
}




// ══════════════════════════════════════════════
// MARK: - Actual Symbol

/* null ==> we don't know its pins, so there is nothing to draw. */
export function symbol_make(part: DB_TPartRow, pins: DB_TPin[]): null | string
{
    if (part.kind === 'Resistor') {
        const symbol: string = (part.category_name === 'Potentiometers') ? 'pot' : 'resistor';
        return `- ${symbol} 0,0 right  ${ohms(part.resistance!)}`;
    }
    if (part.kind === 'Capacitor') {
        const has_plus: boolean = /^(Electrolytic|Tantalum)/.test(part.category_name);
        return `- ${has_plus ? 'polar' : 'capacitor'} 0,0 right  ${farads(part.capacitance!)}`;
    }
    if (part.name.startsWith('LDR')) return '- ldr 0,0 right  LDR';
    if (pins.length > 0)             return box_text(part, pins);
    return                                  null;
}

import type { DB_TPin }  from '../sql.queries';             // import "type" ==> only the declarations, nothing is loaded while the code runs






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  DRAWING:  from a few lines of text to a schematic    │
 * └───────────────────────────────────────────────────────┘
 *
 * The database has every schematic as text, in schematic.drawing. One line for each thing in it:
 *
 *      U1 part 10,4 10x6 left:2 right:1 bottom:3  LM7805
 *      C1 capacitor 4,6 down  100 nF
 *      - power 4,2  +12 V
 *      - ground 4,14
 *      wire 4,2 4,6
 *      wire C1.b 4,14
 *
 * 1. drawing_read() reads the lines, and works out where every pin is.
 * 2. Schematic.astro draws the result.
 *
 *
 * Where is 10,4?
 *
 * 10 steps to the right and 4 steps down. One step is 10 pixels. The picture gets as big as it has to be, so any corner can be 0,0.
 *
 *
 * Things with two ends:  resistor, capacitor, polar, led, ldr, speaker
 *
 *      R1 resistor 4,6 down  10 kΩ         starts at 4,6 and goes 6 steps down
 *      R1 resistor 4,6 down:left  10 kΩ    the same, with its text on the left
 *
 * R1.a is the end where it starts, R1.b is the other one. For polar (a capacitor with a plus side) and led, a is the plus side.
 * pot is a potentiometer. It also has R1.w, the middle leg:  3 steps along, and 3 to the side.
 * down puts that leg on the left, up puts it on the right.
 *
 *
 * The part itself:  part
 *
 *      U1 part 10,4 10x6 left:2,,6 right:1  NE555
 *
 * A box with its top left corner at 10,4. It's 10 steps wide and 6 high. Pin 2 and pin 6 are on the left.
 * The first pin is 2 steps from the corner, the next one 2 steps later. Nothing between two commas ==> that place stays empty.
 * U1.6 is the outer end of pin 6, 2 steps away from the box. The names of the pins come from the table PIN.
 *
 *
 * Without a name:  power, ground, tag
 *
 *      - power 4,2  +5 V                   a supply
 *      - ground 4,14
 *      - tag 30,8 right  Arduino D2        a wire that goes to something outside of the picture
 *
 *
 * Wires
 *
 *      wire U1.6 6,~ ~,12 R1.a             through all these points, one after another
 *
 * ~ ==> the same as the point before. So 6,~ goes sideways to 6, and ~,12 goes up or down to 12. Wires never go diagonal.
 * If a wire ends on another wire, they are connected, and get a dot. If they only cross, they aren't.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type SCHEM_TPoint  = { x: number;  y: number };                      // in steps
export type SCHEM_TTurn   = 'right' | 'down' | 'left' | 'up';
export type SCHEM_TSide   = 'left' | 'right' | 'top' | 'bottom';
export type SCHEM_TSymbol = 'part' | 'resistor' | 'capacitor' | 'polar' | 'led' | 'ldr' | 'speaker' | 'pot' | 'power' | 'ground' | 'tag';

export type SCHEM_TBoxPin = {
    number: number;
    label:  string;                                         // 'TRIG',  from the table PIN
    side:   SCHEM_TSide;
    edge:   SCHEM_TPoint;                                   // where it leaves the box
    end:    SCHEM_TPoint;                                   // where a wire can start
};

export type SCHEM_TItem = {
    ref:       string;                                      // 'R1',  '' ==> it has no name
    symbol:    SCHEM_TSymbol;
    at:        SCHEM_TPoint;
    turn:      SCHEM_TTurn;
    text_left: boolean;                                     // its text goes on the left. Only for things that stand upright
    value:     string;                                      // '10 kΩ'
    size:      SCHEM_TPoint;                                // of the box. 0,0 for everything else
    box_pins:  SCHEM_TBoxPin[];
    ends:      Map<string, SCHEM_TPoint>;                   // 'a' ==> where it is,  '6' ==> pin 6 of the box
};

export type SCHEM_TWire = SCHEM_TPoint[];

export type SCHEM_TDrawing = {
    items: SCHEM_TItem[];
    wires: SCHEM_TWire[];
    dots:  SCHEM_TPoint[];                                  // where three or more wires meet
};




// ══════════════════════════════════════════════
// MARK: - Sizes

export const LENGTH:     number = 6;                        // of a resistor, with its two wires
export const PIN_LENGTH: number = 2;                        // outside of the box
       const PIN_GAP:    number = 2;                        // from one pin to the next, and from the corner to the first one

const SYMBOLS: string[] = ['part', 'resistor', 'capacitor', 'polar', 'led', 'ldr', 'speaker', 'pot', 'power', 'ground', 'tag'];
const ONE_END: string[] = ['power', 'ground', 'tag'];

/* One step in that direction. */
const STEP: Record<SCHEM_TTurn, SCHEM_TPoint> = {
    right: { x:  1, y:  0 },
    down:  { x:  0, y:  1 },
    left:  { x: -1, y:  0 },
    up:    { x:  0, y: -1 },
};




// ══════════════════════════════════════════════
// MARK: - Reading one item

/* '12,8'  ==>  { x: 12, y: 8 },   null ==> it isn't a point */
function point_read(word: undefined | string): null | SCHEM_TPoint
{
    const found: null | RegExpExecArray = /^(-?\d+),(-?\d+)$/.exec(word ?? '');

    return (found === null) ? null : { x: Number(found[1]), y: Number(found[2]) };
}

/* "along" steps in the direction that it's turned, and "aside" steps to its right hand. */
function point_move(at: SCHEM_TPoint, turn: SCHEM_TTurn, along: number, aside: number): SCHEM_TPoint
{
    const step: SCHEM_TPoint = STEP[turn];

    return {
        x: at.x + step.x * along - step.y * aside,
        y: at.y + step.y * along + step.x * aside,
    };
}

function box_pin_make(item: SCHEM_TItem, side: SCHEM_TSide, place: number, pin: DB_TPin): SCHEM_TBoxPin
{
    const { at, size }: SCHEM_TItem = item;
    const away:         number      = PIN_GAP * (place + 1);                // from the corner

    let edge: SCHEM_TPoint;
    let turn: SCHEM_TTurn;

    switch (side) {
        case 'left':    edge = { x: at.x,          y: at.y + away   };  turn = 'left';   break;
        case 'right':   edge = { x: at.x + size.x, y: at.y + away   };  turn = 'right';  break;
        case 'top':     edge = { x: at.x + away,   y: at.y          };  turn = 'up';     break;
        case 'bottom':  edge = { x: at.x + away,   y: at.y + size.y };  turn = 'down';   break;
    }
    return { number: pin.pin_no, label: pin.label, side: side, edge: edge, end: point_move(edge, turn, PIN_LENGTH, 0) };
}

/* 'left:2,,6'  ==>  two pins, with an empty place between them */
function box_side_read(item: SCHEM_TItem, word: string, pins: DB_TPin[]): void
{
    const [side, numbers]: string[] = word.split(':');

    for (const [place, number] of numbers.split(',').entries()) {
        if (number === '') continue;

        const pin: undefined | DB_TPin = pins.find((row: DB_TPin) => row.pin_no === Number(number));
        if (pin === undefined) throw new Error(`the part has no pin ${number}`);

        const box_pin: SCHEM_TBoxPin = box_pin_make(item, side as SCHEM_TSide, place, pin);
        item.box_pins.push(box_pin);
        item.ends.set(number, box_pin.end);
    }
}

function item_read(words: string[], pins: DB_TPin[]): SCHEM_TItem
{
    const [ref, symbol, place]: string[]            = words;
    const at:                   null | SCHEM_TPoint = point_read(place);

    if (!SYMBOLS.includes(symbol)) throw new Error(`there is no symbol "${symbol}"`);
    if (at === null)               throw new Error(`"${place}" is not a point like 12,8`);

    const item: SCHEM_TItem = {
        ref:       (ref === '-') ? '' : ref,
        symbol:    symbol as SCHEM_TSymbol,
        at:        at,
        turn:      'right',
        text_left: false,
        value:     '',
        size:      { x: 0, y: 0 },
        box_pins:  [],
        ends:      new Map(),
    };
    let next: number = 3;                                   // the first word after the point

    if (symbol === 'part') {
        const size: null | SCHEM_TPoint = point_read(words[next]?.replace('x', ','));
        if (size === null) throw new Error('a part needs its size, like 10x8');

        item.size = size;
        next++;
        while (/^(left|right|top|bottom):/.test(words[next] ?? '')) {
            box_side_read(item, words[next], pins);
            next++;
        }
    }
    else {
        const turned: null | RegExpExecArray = /^(right|down|left|up)(:left)?$/.exec(words[next] ?? '');

        if (turned !== null) {
            item.turn      = turned[1] as SCHEM_TTurn;
            item.text_left = (turned[2] !== undefined);
            next++;
        }

        item.ends.set('a', at);
        if (!ONE_END.includes(symbol)) item.ends.set('b', point_move(at, item.turn, LENGTH, 0));
        if (symbol === 'pot')          item.ends.set('w', point_move(at, item.turn, LENGTH / 2, LENGTH / 2));
    }

    item.value = words.slice(next).join(' ');
    return item;
}




// ══════════════════════════════════════════════
// MARK: - Reading one wire

/* 'U1.6' */
function end_find(items: SCHEM_TItem[], word: string): SCHEM_TPoint
{
    const [ref, name]: string[]              = word.split('.');
    const item:        undefined | SCHEM_TItem  = items.find((other: SCHEM_TItem) => other.ref !== '' && other.ref === ref);
    const end:         undefined | SCHEM_TPoint = item?.ends.get(name);

    if (end === undefined) throw new Error(`there is no "${word}"`);
    return end;
}

function wire_read(words: string[], items: SCHEM_TItem[]): SCHEM_TWire
{
    const wire: SCHEM_TWire = [];

    for (const word of words) {
        const before: undefined | SCHEM_TPoint = wire.at(-1);
        const filled: string                   = word.replace(/^~,/, `${before?.x},`).replace(/,~$/, `,${before?.y}`);
        const point:  SCHEM_TPoint             = point_read(filled) ?? end_find(items, word);

        if (before !== undefined && before.x !== point.x && before.y !== point.y) {
            throw new Error(`the wire goes diagonal to "${word}"`);
        }
        wire.push(point);
    }
    if (wire.length < 2) throw new Error('a wire needs two points');
    return wire;
}




// ══════════════════════════════════════════════
// MARK: - Dots

export function is_between(point: SCHEM_TPoint, from: SCHEM_TPoint, to: SCHEM_TPoint): boolean
{
    return point.x >= Math.min(from.x, to.x) && point.x <= Math.max(from.x, to.x)
        && point.y >= Math.min(from.y, to.y) && point.y <= Math.max(from.y, to.y);
}

function is_same(one: SCHEM_TPoint, other: SCHEM_TPoint): boolean { return one.x === other.x && one.y === other.y; }

/* How many lines go away from this point. A wire that runs through it counts twice. */
function lines_count(point: SCHEM_TPoint, items: SCHEM_TItem[], wires: SCHEM_TWire[]): number
{
    let count: number = 0;

    for (const item of items) {
        for (const end of item.ends.values()) {
            if (is_same(point, end)) count++;
        }
    }
    for (const wire of wires) {
        for (let i = 1; i < wire.length; i++) {
            if (!is_between(point, wire[i - 1], wire[i])) continue;

            if (is_same(point, wire[i - 1]) || is_same(point, wire[i])) count += 1;
            else                                                        count += 2;
        }
    }
    return count;
}

function dots_make(items: SCHEM_TItem[], wires: SCHEM_TWire[]): SCHEM_TPoint[]
{
    const points: SCHEM_TPoint[]            = [...wires.flat(), ...items.flatMap((item: SCHEM_TItem) => [...item.ends.values()])];
    const dots:   Map<string, SCHEM_TPoint> = new Map();                    // a Map, so the same point isn't in there twice

    for (const point of points) {
        if (lines_count(point, items, wires) >= 3) dots.set(`${point.x},${point.y}`, point);
    }
    return [...dots.values()];
}




// ══════════════════════════════════════════════
// MARK: - Actual Reading

/* A mistake in the text throws an Error, that says in which line it is. */
export function drawing_read(text: string, pins: DB_TPin[]): SCHEM_TDrawing
{
    const items: SCHEM_TItem[] = [];
    const wires: SCHEM_TWire[] = [];

    for (const [i, line] of text.split('\n').entries()) {
        const words: string[] = line.trim().split(/\s+/);
        if (words[0] === '') continue;                      // an empty line

        try {
            if (words[0] === 'wire') wires.push(wire_read(words.slice(1), items));          // so an item has to be above its wires
            else                     items.push(item_read(words, pins));
        }
        catch (error) {
            throw new Error(`Line ${i + 1} of the drawing: ${(error as Error).message}.`);
        }
    }
    return { items: items, wires: wires, dots: dots_make(items, wires) };
}

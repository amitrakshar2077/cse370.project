






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PROSE:  from plain text to blocks                    │
 * └───────────────────────────────────────────────────────┘
 *
 * A tutorial is saved as plain text. In here we find out what is what, so that the page can draw it properly.
 *
 * 1. prose() cuts the text at the empty lines, and turns every group into blocks:
 *
 *          An LED needs a resistor.                ==>  text
 *          You also need: a breadboard             ==>  also
 *          1. Put the LED in.                      ==>  steps
 *          digitalWrite(13, HIGH);                 ==>  code
 *
 * 2. pieces() looks inside of one line, and finds the names that should look like code: loop(), GND, GPIO 4
 *
 * src/components/Prose.astro draws them.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type PROSE_TPiece = { code: boolean; text: string };
export type PROSE_TStep  = { n:    number;  text: string; code: string[] };

export type PROSE_TText  = { type: 'text';  text:  string };
export type PROSE_TAlso  = { type: 'also';  text:  string; label: string };
export type PROSE_TCode  = { type: 'code';  text:  string };
export type PROSE_TSteps = { type: 'steps'; items: PROSE_TStep[] };

export type PROSE_TBlock = PROSE_TText | PROSE_TAlso | PROSE_TCode | PROSE_TSteps;




// ══════════════════════════════════════════════
// MARK: - Patterns

const EMPTY_LINE:     RegExp = /\n[ \t]*\n\s*?(?=\S|[ \t])/;                // between two groups
const CODE_LINE:      RegExp = /^\s*(#include\b|\/\/)|[;{}]\s*$/;           // starts with #include or //,  or ends with ; { }
const STEP_LINE:      RegExp = /^\s*(\d+)\.\s+(.*)$/;                       // "1. Put the LED in."
const ALSO_LINE:      RegExp = /^(You also need:)\s+(.+)$/i;
const TEXT_THEN_CODE: RegExp = /^(.*?:)\s+(\S.*;)$/;                        // "In loop(), write: a(); b();"

/* Function calls, and the names that are printed next to the pins. */
const NAMES: RegExp = /\b[A-Za-z_][\w.]*\([^()\n]*\)|(?<![\w+−-])(?:VCC|GND|SDA|SCL|3V3|5V|Trig|Echo|GPIO \d+|A\d|(?:IN|OUT)[+−]|OUT)(?![\w+−])/g;

/* The space between a number and its unit, and between "pin" and its number. */
const UNIT_SPACE: RegExp = /(\d) (?=(?:[kM]?Ω|[µnp]?F|[µm]?[VAs]|cm|mm)(?![\p{L}\d]))|(?<=\bpin) (?=\d)/gu;




// ══════════════════════════════════════════════
// MARK: - Blocks

function is_code(line: string): boolean { return CODE_LINE.test(line); }

/* "In loop(), write: a(); b();" is a sentence and then code. Every call gets its own line, but a for (;;) stays in one piece. */
function step_make(n: number, line: string): PROSE_TStep
{
    const found: null | RegExpMatchArray = line.match(TEXT_THEN_CODE);
    if (found === null) return { n: n, text: line, code: [] };

    const text: string = found[1];
    const code: string = found[2];

    if (/\bfor\b/.test(code)) return { n: n, text: text, code: [code] };
    else                      return { n: n, text: text, code: [code.replace(/;\s+(?=\S)/g, ';\n')] };
}

/* If the step before the code ends in ":", the code belongs to that step. */
function code_add(blocks: PROSE_TBlock[], code: string): void
{
    const last: undefined | PROSE_TBlock = blocks.at(-1);
    const step: undefined | PROSE_TStep  = (last?.type === 'steps') ? last.items.at(-1) : undefined;

    if (step?.text.endsWith(':')) step.code.push(code);
    else                          blocks.push({ type: 'code', text: code });
}

/* A step goes to the steps before it, if its number is the next one. Otherwise a new list starts. */
function step_add(blocks: PROSE_TBlock[], step: PROSE_TStep): void
{
    const last: undefined | PROSE_TBlock = blocks.at(-1);

    if (last?.type === 'steps' && step.n === last.items.at(-1)!.n + 1) last.items.push(step);
    else                                                               blocks.push({ type: 'steps', items: [step] });
}

/* is_first ==> there was an empty line before this one, so it can't go on with the text before it. */
function line_add(blocks: PROSE_TBlock[], line: string, is_first: boolean): void
{
    const last: undefined | PROSE_TBlock     = blocks.at(-1);
    const step: null      | RegExpMatchArray = line.match(STEP_LINE);
    const also: null      | RegExpMatchArray = line.match(ALSO_LINE);

    if      (step !== null)                        step_add(blocks, step_make(Number(step[1]), step[2].trim()));
    else if (also !== null)                        blocks.push({ type: 'also', label: also[1], text: also[2] });
    else if (!is_first && last?.type === 'text')   last.text += `\n${line}`;
    else                                           blocks.push({ type: 'text', text: line });
}

export function prose(content: string): PROSE_TBlock[]
{
    const blocks: PROSE_TBlock[] = [];
    const groups: string[]       = content.replace(/\r\n?/g, '\n').trim().split(EMPTY_LINE);

    for (const group of groups) {
        const lines: string[] = group.split('\n');

        if (lines.every(is_code)) {
            code_add(blocks, group);
            continue;
        }
        for (const [i, line] of lines.entries()) {
            line_add(blocks, line, i === 0);
        }
    }
    return blocks;
}




// ══════════════════════════════════════════════
// MARK: - Pieces of one line

export function pieces(line: string): PROSE_TPiece[]
{
    const text:   string         = line.replace(UNIT_SPACE, '$1\u00a0');    // \u00a0 ==> a space where the line can't break, so "5 V" stays together
    const result: PROSE_TPiece[] = [];

    let end: number = 0;                                    // everything before this is already in the result

    for (const found of text.matchAll(NAMES)) {
        const name: string = found[0];

        if (found.index > end) {
            result.push({ code: false, text: text.slice(end, found.index) });
        }
        result.push({ code: true, text: name });
        end = found.index + name.length;
    }

    if (end < text.length) {
        result.push({ code: false, text: text.slice(end) });
    }
    return result;
}

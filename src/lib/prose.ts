// Tutorials are saved as plain text. This finds the steps, the code and the “You also need” line in it, so the page can set them properly.
export type Piece = { code: boolean; text: string };
export type Step = { n: number; text: string; code: string[] };
export type Block =
  | { type: 'text'; text: string }
  | { type: 'also'; label: string; text: string }
  | { type: 'code'; text: string }
  | { type: 'steps'; items: Step[] };

const isCode = (line: string) => /^\s*(#include\b|\/\/)|[;{}]\s*$/.test(line);

/** “In loop(), write: a(); b();” is a sentence, then code. Each call goes on its own line. */
function step(n: number, line: string): Step {
  const [, text, code] = line.match(/^(.*?:)\s+(\S.*;)$/) ?? [];
  if (!code) return { n, text: line, code: [] };
  return { n, text, code: [/\bfor\b/.test(code) ? code : code.replace(/;\s+(?=\S)/g, ';\n')] };
}

export function prose(content: string): Block[] {
  const blocks: Block[] = [];
  for (const group of content.replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n\s*?(?=\S|[ \t])/)) {
    const lines = group.split('\n');
    const last = blocks.at(-1);
    if (lines.every(isCode)) {
      // Code after a step that ends in “:” belongs to that step.
      const owner = last?.type === 'steps' ? last.items.at(-1) : undefined;
      if (owner?.text.endsWith(':')) owner.code.push(group);
      else blocks.push({ type: 'code', text: group });
      continue;
    }
    for (const [i, line] of lines.entries()) {
      const before = blocks.at(-1);
      const numbered = line.match(/^\s*(\d+)\.\s+(.*)$/);
      if (numbered) {
        const item = step(Number(numbered[1]), numbered[2].trim());
        if (before?.type === 'steps' && item.n === before.items.at(-1)!.n + 1) before.items.push(item);
        else blocks.push({ type: 'steps', items: [item] });
        continue;
      }
      const also = line.match(/^(You also need:)\s+(.+)$/i);
      if (also) blocks.push({ type: 'also', label: also[1], text: also[2] });
      else if (i > 0 && before?.type === 'text') before.text += `\n${line}`;
      else blocks.push({ type: 'text', text: line });
    }
  }
  return blocks;
}

// Function calls, and the names printed next to the pins.
const NAMES = /\b[A-Za-z_][\w.]*\([^()\n]*\)|(?<![\w+−-])(?:VCC|GND|SDA|SCL|3V3|5V|Trig|Echo|GPIO \d+|A\d|(?:IN|OUT)[+−]|OUT)(?![\w+−])/g;

export function pieces(line: string): Piece[] {
  // A number stays on the same line as its unit, and “pin” with its number.
  const text = line.replace(/(\d) (?=(?:[kM]?Ω|[µnp]?F|[µm]?[VAs]|cm|mm)(?![\p{L}\d]))|(?<=\bpin) (?=\d)/gu, '$1\u00a0');
  const out: Piece[] = [];
  let end = 0;
  for (const m of text.matchAll(NAMES)) {
    if (m.index > end) out.push({ code: false, text: text.slice(end, m.index) });
    out.push({ code: true, text: m[0] });
    end = m.index + m[0].length;
  }
  if (end < text.length) out.push({ code: false, text: text.slice(end) });
  return out;
}

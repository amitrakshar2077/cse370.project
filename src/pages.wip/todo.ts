// Reads and changes todo.md, the list behind /wip.
//   ## 5. Orders and checkout     an item, with its number
//   Due: 2027-01-12               optional: when it has to be finished
//   Waits for: 1, 4               optional: items that have to be finished first
//   Who: Rey, Nadia               optional: the tags of who worked on it
//   - [ ] Vouchers                a step; [x] means done
//   - [ ] Manufacturers [EER]     a step that needs something V1 of the EER doesn't have, the one we promised. It keeps [EER], also when V2 has it
//   Team: Rey, Nadia              under the page's title: everyone tagged so far. The place in it decides the colour of a tag
//   Now: 4                        under the page's title: the item picked to work on. Without it, the first one that can start
// Where an item shows on the page (now, waiting, done...) follows from its ticks.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import builtSettings from './settings.json';
import built from './todo.md?raw';

const FILE = join(process.cwd(), 'src/pages.wip/todo.md');
const STEP = /^- \[( |x)\] (.+)$/i;
const ITEM = /^## (\d+)\. (.+)$/;
const WHO = /^Who: ?(.*)$/i;
const TEAM = /^Team: ?(.*)$/i;
const DUE = /^Due: ?(\d{4}-\d\d-\d\d)$/i;
const NOW = /^Now: ?(\d+)$/i;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const UNDRAWN = / *\[EER\]$/i;
const names = (text = '') => text.split(',').map((n) => n.trim()).filter(Boolean);

// The dev server reads the file itself, so a change shows at once. A deployed site only has the copy from its build.
const read = async () => (import.meta.env.DEV ? await readFile(FILE, 'utf8') : built).replace(/\r\n/g, '\n');

export interface Item {
  no: number;
  title: string;
  needs: number[];
  who: string[];
  due?: string;
  /** `text` is the step as it is in the file, `words` the same without [EER]. */
  steps: { text: string; words: string; undrawn: boolean; done: boolean }[];
}

export async function groups() {
  await queue; // never show a file that is half written
  const items: Item[] = [];
  let team: string[] = [];
  let picked = 0;
  let at: Item | undefined; // the item the line belongs to
  for (const line of (await read()).split('\n')) {
    const item = line.match(ITEM);
    const step = line.match(STEP);
    const needs = line.match(/^Waits for: (.+)$/i);
    const who = line.match(WHO);
    const due = line.match(DUE);
    if (NOW.test(line)) picked = Number(line.match(NOW)![1]);
    if (TEAM.test(line)) team = names(line.match(TEAM)![1]);
    if (item) items.push(at = { no: Number(item[1]), title: item[2].trim(), needs: [], who: [], steps: [] });
    else if (line.startsWith('## ')) at = undefined;
    else if (step) {
      const text = step[2].trim();
      at?.steps.push({ text, words: text.replace(UNDRAWN, ''), undrawn: UNDRAWN.test(text), done: step[1] !== ' ' });
    }
    else if (needs) at?.needs.push(...needs[1].split(',').map(Number));
    else if (due && at) at.due = due[1];
    else if (who && at) at.who = names(who[1]);
  }

  const isDone = (i: Item) => i.steps.length > 0 && i.steps.every((s) => s.done);
  const done = items.filter(isDone);
  const rows = items.map((i) => ({ ...i, after: items.filter((o) => i.needs.includes(o.no) && !isDone(o)) }));
  const open = rows.filter((i) => !done.some((d) => d.no === i.no));
  const free = open.filter((i) => i.after.length === 0);
  const now = free.find((i) => i.no === picked) ?? free[0];
  return {
    total: items.length,
    done: done.length,
    team: [...new Set([...team, ...items.flatMap((i) => i.who)])],
    groups: [
      { name: 'Now', items: now ? [now] : [] },
      { name: 'Can start too', items: free.filter((i) => i !== now) },
      { name: 'Waiting', items: open.filter((i) => i.after.length > 0) },
      { name: 'Done', items: rows.filter((i) => done.some((d) => d.no === i.no)) },
    ].filter((g) => g.items.length > 0),
  };
}

/** "due 12 Jan", and whether that is close ("soon": three days or less, or late). Days are counted in Dhaka, wherever the site runs. */
export function dueText(due: string) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 864e5);
  const far = Math.abs(days) > 180; // then the year matters
  const date = new Date(due).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: far ? 'numeric' : undefined });
  const text = days === 0 ? 'due today' : days === 1 ? 'due tomorrow' : days === -1 ? '1 day late' : days < 0 ? `${-days} days late` : `due ${date}`;
  return { text, soon: days <= 3 };
}

// The dev server also answers phones and tunnels, so changes are only taken from a browser on this computer.
export function canEdit(request: Request, address: string) {
  if (!import.meta.env.DEV) return false;
  const host = request.headers.get('host') ?? '';
  const origin = request.headers.get('origin');
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    && /^(::1|(::ffff:)?127\.0\.0\.1)$/.test(address)
    && (request.method === 'GET' || origin === `http://${host}`);
}

let queue: Promise<unknown> = Promise.resolve();
// How the page looks (dark, paper, Compact) is kept in settings.json, so every browser on this computer shows the same.
// Other visitors start with it; what they change stays in their own browser.
const SETTINGS = join(process.cwd(), 'src/pages.wip/settings.json');
const papers = ['white', 'overcast', 'fog', 'cream'];
/** `folded` has the names of the actions in the notes that show as one line, `closed` the titles of the folded sheets, `drawing` which EER shows, `schema` which schema, `compact` folds Done to its titles and `slim` Can start too. */
type Settings = Omit<typeof builtSettings, 'folded' | 'closed'> & { folded: string[]; closed: string[]; drawing?: string; schema?: string; slim?: boolean };
export async function settings(): Promise<Settings> {
  if (!import.meta.env.DEV) return builtSettings;
  try { return { ...builtSettings, ...JSON.parse(await readFile(SETTINGS, 'utf8')) }; } catch { return builtSettings; }
}
async function set(name: string, value: string): Promise<string | void> {
  const now: Record<string, unknown> = await settings();
  if (name === 'paper' && papers.includes(value)) now.paper = value;
  else if (name === 'dark' || name === 'compact' || name === 'slim') now[name] = value === '1';
  else if (name === 'folded' || name === 'closed') now[name] = value.split(',').map((n) => n.trim().slice(0, 60)).filter(Boolean).slice(0, 50);
  else if (name === 'drawing' || name === 'schema') now[name] = value.trim().slice(0, 60);
  else return 'Unknown setting.';
  await writeFile(SETTINGS, `${JSON.stringify(now, null, 2)}\n`);
}

/** One change to item number "item": returns a sentence when it was refused.
 *  toggle (a step; "to" = 1 or 0, else the other way round) | add (a step; "at" and "done" when a deleted one comes back)
 *  rename (a step, "text" = the new words) | remove (a step) | now | due (a date, or empty for none) | tag, untag (a name). One at a time.
 *  Without an item: set (dark, paper, compact, slim, folded, closed, drawing or schema) to "value". */
export function change(form: FormData) {
  const run = queue.then(() => save(form));
  queue = run.catch(() => {});
  return run;
}

async function save(form: FormData): Promise<string | void> {
  if (form.has('set')) return set(String(form.get('set')), String(form.get('value')));
  const no = Number(form.get('item'));
  const text = (name: string, max = 80) => String(form.get(name) ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const lines = (await read()).split('\n');
  const before = lines.join('\n');

  const start = lines.findIndex((l) => Number(l.match(ITEM)?.[1]) === no);
  if (start < 0) return 'That item is not in the list any more.';
  const next = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  const end = next < 0 ? lines.length : next;
  const inside = (test: (line: string) => boolean) => lines.findIndex((l, i) => i > start && i < end && test(l));
  // Steps are found by their words, so an item can't have the same one twice.
  const step = (words: string) => inside((l) => same(l.match(STEP)?.[2].trim() ?? '', words));
  // A line under the page's title ("Team:", "Now:") or under the item's title ("Who:", "Due:").
  const put = (kind: RegExp, line: string, item: boolean) => {
    const old = item ? inside((l) => kind.test(l)) : lines.findIndex((l) => kind.test(l));
    if (old >= 0) lines.splice(old, 1, ...(line ? [line] : []));
    else if (line) lines.splice(item ? start + 1 : 1, 0, line);
  };

  if (form.has('toggle')) {
    const at = step(text('toggle', 200));
    if (at < 0) return 'That step is not in the list any more.';
    const done = form.has('to') ? form.get('to') === '1' : lines[at].startsWith('- [ ]');
    lines[at] = lines[at].replace(/^- \[.\]/, done ? '- [x]' : '- [ ]');
  } else if (form.has('rename') || form.has('remove')) {
    const at = step(text(form.has('rename') ? 'rename' : 'remove', 200));
    if (at < 0) return 'That step is not in the list any more.';
    if (form.has('remove')) lines.splice(at, 1);
    else {
      const words = text('text');
      const twin = step(words);
      if (!words) return;
      if (twin >= 0 && twin !== at) return `“${words}” is already a step here.`;
      lines[at] = lines[at].slice(0, 6) + words;
    }
  } else if (text('add')) {
    if (step(text('add')) >= 0) return `“${text('add')}” is already a step here.`;
    const steps = lines.flatMap((l, i) => (i > start && i < end && STEP.test(l) ? [i] : []));
    let last = end - 1;
    while (last > start && !lines[last].trim()) last--;
    const at = form.has('at') ? steps[Number(form.get('at'))] : undefined;
    lines.splice(at ?? last + 1, 0, `- [${form.get('done') === '1' ? 'x' : ' '}] ${text('add')}`);
  } else if (form.has('now')) {
    put(NOW, `Now: ${no}`, false);
  } else if (form.has('due')) {
    const due = text('due');
    if (due && !DUE.test(`Due: ${due}`)) return 'That is not a date.';
    put(DUE, due && `Due: ${due}`, true);
  } else if (form.has('untag') || text('tag', 60)) {
    const old = inside((l) => WHO.test(l));
    let who = old < 0 ? [] : names(lines[old].match(WHO)![1]);
    // A new name joins the team; a known one keeps the team's spelling.
    const team = names(lines.find((l) => TEAM.test(l))?.match(TEAM)![1]);
    if (form.has('untag')) who = who.filter((n) => n !== form.get('untag'));
    else for (const name of names(text('tag', 60))) {
      const known = team.find((n) => same(n, name)) ?? name;
      if (!team.includes(known)) team.push(known);
      if (!who.some((n) => same(n, known))) who.push(known);
    }
    put(WHO, who.length ? `Who: ${who.join(', ')}` : '', true);
    if (team.length) put(TEAM, `Team: ${team.join(', ')}`, false);
  }
  const after = lines.join('\n');
  if (after !== before) await writeFile(FILE, after);
}

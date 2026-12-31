// A small library for relational schemas. Describe the tables with schema({ ... }) as in electro2077.schema.ts, draw them with <Schema of={it} />.
//
//   import { fk, key, schema } from './schema';
//   export default schema({
//     People: { pen: 'orchid', tables: {
//       User: { columns: [key('user_id'), 'email'] },
//       Customer: { pen: 'violet', columns: [key(fk('user_id', 'User')), 'street'] },
//     } },
//     Orders: { pen: 'orange', tables: {
//       Order: { columns: [key('order_id'), 'status', fk('customer_id', 'Customer')] },
//     } },
//   });
//
// Nothing needs a place: the tables stand below each other in this order, and the lines find their own way.
// Lines to the same key join into one, in the colour of the table they go to. A wrong table name is an error on the page.
import { path, wide, type Pen, type Point } from './eer';

export interface Way {
  /** The side it runs along. 'over': straight up from its column to the table just above. Left unless the table it points to says otherwise. */
  side?: 'left' | 'right' | 'over';
  /** Where it leaves a column in the middle of its row. Below, unless you say above. */
  out?: 'top' | 'bottom';
}
export interface Column { name: string; key?: boolean; to?: string; way?: Way }

/** Part of the primary key: underlined. */
export const key = (column: string | Column): Column => ({ ...(typeof column === 'string' ? { name: column } : column), key: true });
/** Points to the key of another table, or of its own. */
export const fk = (name: string, to: string, way: Way = {}): Column => ({ name, to, way });

export interface TableDef {
  columns: (string | Column)[];
  /** Its own colour; else the one of its group. */
  pen?: Pen;
  /** A few words beside the name. */
  note?: string;
  /** How far out the lines to it run on the left, 0 is the nearest. Else they find a free place. */
  lane?: number;
}
export type SchemaDef = Record<string, { pen: Pen; tables: Record<string, TableDef> }>;

// ---- Layout ----

export const TAB = 42;
export const ROW = 58;
const GAP = 62; // between a row and the next name
const LEFT = 190; // where the tables start: the lines run on the left of it
const LANE = 26;
const OUT = 24; // how far below a row the lines run

export interface Cell { id: string; name: string; key: boolean; pen?: Pen; x: number; w: number; lights: string; tip?: string }
export interface Table { id: string; name: string; note?: string; pen: Pen; x: number; y: number; w: number; tab: number; cells: Cell[]; near: string }
/** One line, or all that go to the same key drawn as one. */
export interface Wire { id: string; pen: Pen; d: string; tips: string[]; dots: Point[]; near: string; /** The corners, for the checks. */ points: Point[][] }
export type Schema = ReturnType<typeof schema>;

type Link = { id: string; from: Table; at: number; to: Table; side: 'left' | 'right' | 'over' | 'self'; out: 'top' | 'bottom' };

export function schema(def: SchemaDef) {
  const tables = new Map<string, Table>();
  const columns = new Map<Table, Column[]>();
  const lanes = new Map<Table, number>();
  const groups: { name: string; pen: Pen; box: [number, number, number, number] }[] = [];

  let y = 40;
  for (const [name, group] of Object.entries(def)) {
    const top = y;
    y += 46;
    let right = 0;
    for (const [title, t] of Object.entries(group.tables)) {
      const list = t.columns.map((c) => (typeof c === 'string' ? { name: c } : c));
      let x = LEFT;
      const cells = list.map((c): Cell => {
        const w = Math.max(92, Math.ceil(wide(c.name, !!c.key) + 44));
        x += w;
        return { id: `${title}.${c.name}`, name: c.name, key: !!c.key, x: x - w, w, lights: '' };
      });
      const tab = Math.ceil(wide(title) * 1.17 + 32);
      // A long name on a short table: its last column gets wider, so the tab has room to bend down.
      const short = tab + 40 - (x - LEFT);
      if (short > 0) { cells.at(-1)!.w += short; x += short; }
      const table: Table = { id: `t:${title}`, name: title, note: t.note, pen: t.pen ?? group.pen, x: LEFT, y, w: x - LEFT, tab, cells, near: '' };
      tables.set(title, table);
      columns.set(table, list);
      if (t.lane !== undefined) lanes.set(table, t.lane);
      right = Math.max(right, x);
      // The name of the group stays clear of a line that leaves its first table on top.
      const high = list.findLastIndex((c) => c.way?.out === 'top');
      if (y === top + 46 && high >= 0) right = Math.max(right, cells[high].x + cells[high].w / 2 + name.length * 16 + 30);
      y += TAB + ROW + GAP;
    }
    groups.push({ name, pen: group.pen, box: [LEFT - 30, top, right - LEFT + 60, y - top - GAP + 46] });
    y += 40;
  }
  const all = [...tables.values()];
  const width = Math.max(...groups.map((g) => g.box[0] + g.box[2])) + 40;

  // Which column points to which table.
  const links: Link[] = all.flatMap((from) => columns.get(from)!.flatMap((c, at): Link[] => {
    if (!c.to) return [];
    const to = tables.get(c.to);
    if (!to) throw new Error(`Schema: "${from.name}.${c.name}" points to "${c.to}", but there is no such table. There are: ${[...tables.keys()].join(', ')}.`);
    if (!to.cells[0].key) throw new Error(`Schema: "${from.name}.${c.name}" points to "${c.to}", whose first column is not a key.`);
    return [{ id: `l:${from.name}.${c.name}`, from, at, to, side: from === to ? 'self' : c.way?.side ?? 'left', out: c.way?.out ?? 'bottom' }];
  }));

  // The lines to one table share a lane; short ones run nearest to the tables, so they are not crossed.
  const lane = new Map<string, number>();
  for (const side of ['left', 'right'] as const) {
    const runs = all.flatMap((to) => {
      const mine = links.filter((l) => l.to === to && l.side === side);
      if (!mine.length) return [];
      const ys = [to.y, ...mine.map((l) => l.from.y)];
      return [{ to, a: Math.min(...ys), b: Math.max(...ys) + TAB + ROW + OUT, n: lanes.get(to) ?? 0, x: 0 }];
    }).sort((p, q) => p.n - q.n || p.b - p.a - (q.b - q.a));
    const placed: typeof runs = [];
    for (const run of runs) {
      const beside = placed.filter((p) => p.a <= run.b && p.b >= run.a);
      if (side === 'left') {
        while (beside.some((p) => p.n === run.n)) run.n++;
        run.x = LEFT - 56 - run.n * LANE;
      } else {
        const rows = all.filter((t) => t.y <= run.b && t.y + TAB + ROW >= run.a).map((t) => t.x + t.w + 56);
        run.x = Math.max(...rows, ...beside.map((p) => p.x + LANE));
      }
      placed.push(run);
      lane.set(side + run.to.id, run.x);
    }
  }

  const middle = (c: Cell) => c.x + c.w / 2;
  const leaves = (t: Table) => links.some((l) => l.from === t && l.at === 0 && l.side === 'left');
  const comes = (t: Table) => links.some((l) => l.to === t && l.side === 'left');
  // On the left edge of a key both can meet: a line that goes on to another table, and the ones that arrive.
  const edge = (t: Table, arriving: boolean) => t.y + TAB + ROW / 2 + (leaves(t) && comes(t) ? (arriving ? 13 : -13) : 0);

  const routed = links.map((l) => {
    const cell = l.from.cells[l.at];
    const bottom = l.from.y + TAB + ROW;
    const x = l.side === 'left' || l.side === 'right' ? lane.get(l.side + l.to.id)! : middle(cell);
    const points: Point[] = [];
    const last = l.at === l.from.cells.length - 1;
    if (l.side === 'left' && l.at === 0) points.push([l.from.x, edge(l.from, false)]);
    else if (l.side === 'right' && last) points.push([l.from.x + l.from.w, l.from.y + TAB + ROW / 2]);
    else if (l.side === 'over') points.push([x, l.from.y + TAB]);
    else if (l.side === 'self') points.push([x, bottom]);
    else if (l.out === 'top') points.push([middle(cell), l.from.y + TAB], [middle(cell), l.from.y - 18]);
    else points.push([middle(cell), bottom], [middle(cell), bottom + OUT]);
    // Into the left edge of the key, or from below into its middle.
    if (l.side === 'left') {
      const end = edge(l.to, true);
      points.push([x, points.at(-1)![1]], [x, end], [l.to.x - 2, end]);
    } else {
      const under = l.to.y + TAB + ROW;
      points.push([x, points.at(-1)![1]], [x, under + OUT], [middle(l.to.cells[0]), under + OUT], [middle(l.to.cells[0]), under + 2]);
    }
    return { ...l, points: points.filter((p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]) };
  });

  // The line stops inside the arrowhead.
  const line = (points: Point[]) => {
    const [a, b] = [points.at(-2)!, points.at(-1)!];
    const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return path([...points.slice(0, -1), [b[0] - ((b[0] - a[0]) / far) * 9, b[1] - ((b[1] - a[1]) / far) * 9]], 16);
  };
  const tip = (points: Point[]) => {
    const [[ax], [x, y]] = [points.at(-2)!, points.at(-1)!];
    return ax === x ? `M${x} ${y}l-7 14q7 -4 14 0Z` : `M${x} ${y}l-14 -7q4 7 0 14Z`;
  };
  const wire = (id: string, near: string, list: typeof routed): Wire => ({
    id, near, pen: list[0].to.pen, points: list.map((l) => l.points),
    d: list.map((l) => line(l.points)).join(''), tips: [...new Set(list.map((l) => tip(l.points)))], dots: list.map((l) => l.points[0]),
  });

  const wires = all.filter((t) => links.some((l) => l.to === t)).map((t) => wire(`k:${t.name}`, '', routed.filter((l) => l.to === t)));
  // Each one by itself, seen only when you point at one of its ends.
  const single = routed.map((l) => wire(l.id, '', [l]));

  for (const t of all) {
    const mine = links.filter((l) => l.from === t);
    const coming = links.filter((l) => l.to === t);
    t.near = [...new Set([t.id, ...mine.flatMap((l) => [l.id, l.to.id]), ...(coming.length ? [`k:${t.name}`] : []), ...coming.map((l) => l.from.id)])].join(' ');
    const whole = t.cells.filter((c) => c.key).length === 1;
    t.cells.forEach((c, i) => {
      const out = mine.find((l) => l.at === i);
      const said = [c.key && (whole ? 'primary key' : 'part of the primary key')];
      const lights: string[] = [];
      if (out) {
        c.pen = out.to.pen;
        lights.push(out.id, out.to.cells[0].id);
        said.push(`points to ${out.to === t ? 'its own' : `${out.to.name}’s`} ${out.to.cells[0].name}`);
      }
      if (i === 0 && coming.length) {
        c.pen = t.pen;
        lights.push(`k:${t.name}`, ...coming.map((l) => l.from.cells[l.at].id));
        said.push(coming.length === 1 ? 'one column points here' : `${coming.length} columns point here`);
      }
      c.lights = lights.join(' ');
      c.tip = said.filter(Boolean).join(', ') || undefined;
    });
  }

  return { size: [width, y] as Point, groups, tables: all, wires, single };
}

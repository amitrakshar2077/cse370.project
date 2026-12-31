// A small library for EER diagrams. Describe the diagram with eer({ ... }) as in electro2077.ts, draw it with <Eer of={diagram} />.
//
//   import { eer, key, multi } from './eer';
//   export default eer({
//     size: [1000, 600],
//     entities: {
//       Customer: { at: [200, 100], pen: 'orchid', attributes: [key('user_id'), 'name', multi('phone')] },
//       Order: { at: [800, 100], pen: 'orange', attributes: [key('order_id'), 'status'] },
//     },
//     relationships: {
//       places: { at: [500, 170], links: [['Customer', '1'], ['Order', 'n', { total: true }]] },
//     },
//   });
//
// You only say where things are; the lines find their own way. A wrong entity name is a type error, and an error on the page.
// What we added after the first version is marked with a purple pen: added('username'), or `added: true` on an entity, a relationship or a specialisation.

export type Side = 'left' | 'right' | 'top' | 'bottom';
/** The colours, set in eer.css. */
export type Pen = 'orchid' | 'orange' | 'blue' | 'lime' | 'pink' | 'teal' | 'gold' | 'gray'
  | 'violet' | 'slate' | 'clay' | 'green' | 'red' | 'olive'; // these only in a schema, set in schema.css
export type Point = [x: number, y: number];

export type Kind = 'simple' | 'key' | 'partial' | 'multi' | 'derived' | 'composite';
export interface Attribute { name: string; kind: Kind; parts?: AttributeLike[]; added?: boolean }
/** What the kinds mean, for the legend and for pointing at one. */
export const SAYS: Record<Exclude<Kind, 'simple'>, [name: string, meaning: string]> = {
  key: ['key', 'identifies it'],
  partial: ['partial key', 'with its owner’s key'],
  multi: ['multivalued', 'several values'],
  derived: ['derived', 'worked out, not stored'],
  composite: ['composite', 'made of parts'],
};
/** A plain attribute is just its name. */
export type AttributeLike = string | Attribute;

/** Identifies the entity: underlined. */
export const key = (name: string): Attribute => ({ name, kind: 'key' });
/** Identifies a weak entity together with its owner: underlined with dashes. */
export const partial = (name: string): Attribute => ({ name, kind: 'partial' });
/** Can have several values. With parts, each value is made of those. */
export const multi = (name: string, ...parts: AttributeLike[]): Attribute => ({ name, kind: 'multi', parts });
/** Worked out from other data, not stored. */
export const derived = (name: string): Attribute => ({ name, kind: 'derived' });
/** Made of parts. */
export const composite = (name: string, ...parts: AttributeLike[]): Attribute => ({ name, kind: 'composite', parts });

const whole = (a: AttributeLike): Attribute => (typeof a === 'string' ? { name: a, kind: 'simple' } : a);
/** Not in the first version. Works on any attribute, also on a part of one. */
export const added = (a: AttributeLike): Attribute => ({ ...whole(a), added: true });

export interface EntityDef {
  /** The middle of its top edge. */
  at: Point;
  pen?: Pen;
  attributes?: AttributeLike[];
  /** Can't be identified without its owner: drawn with a double edge. */
  weak?: boolean;
  width?: number;
  /** Lay the attributes out in this many columns. */
  columns?: number;
  /** Not in the first version. */
  added?: boolean;
}

export interface LinkOptions {
  /** Every one of them takes part: a double line. Otherwise taking part is optional. */
  total?: boolean;
  /** The side of the entity where the line starts. */
  from?: Side;
  /** Start this far from the middle of that side (right or down is positive). */
  shift?: number;
  /** The corner of the diamond where the line ends. */
  into?: Side;
  /** Where a line with two bends turns: an x or a y. */
  bend?: number;
}
export type LinkDef<E extends string> = [entity: E, cardinality: '1' | 'n' | 'm', options?: LinkOptions];

export interface RelationshipDef<E extends string> {
  /** The middle of the diamond. */
  at: Point;
  links: LinkDef<E>[];
  attributes?: AttributeLike[];
  /** Where its attributes start, from the middle of the diamond: below, above or beside it. Without it they hang below. */
  attributesAt?: Point;
  /** Gives a weak entity its identity: a double diamond. */
  identifying?: boolean;
  /** What to write when it isn't the name, e.g. for a second "has". */
  label?: string;
  /** Not in the first version. */
  added?: boolean;
}

export interface SpecialisationDef<E extends string> {
  of: E;
  into: E[];
  /** The middle of the circle. */
  at: Point;
  /** disjoint: only one of them (d). overlapping: several at once (o). */
  kind: 'disjoint' | 'overlapping';
  /** Every one is at least one of them: a double line. */
  total?: boolean;
  /** Not in the first version. */
  added?: boolean;
}

export interface GroupDef { pen: Pen; box: [x: number, y: number, width: number, height: number]; label?: 'left' | 'right' }

export interface EerDef<E extends string> {
  size: Point;
  /** Tinted areas behind what belongs together. */
  groups?: Record<string, GroupDef>;
  entities: Record<E, EntityDef>;
  relationships?: Record<string, RelationshipDef<NoInfer<E>>>;
  specialisations?: SpecialisationDef<NoInfer<E>>[];
  /** The top left corner of the legend. */
  legend?: Point;
}

// ---- Layout: from the description to places and lines ----

export const HEAD = 54;
export const ROW = 29;
const PAD = 11;
const BEND = 14;
export const DIAMOND = 76;
export const SLIP = 28; // an attribute of a relationship

export interface Row { name: string; kind: Kind | 'part'; last?: boolean; /** Of a part: the attribute it is a part of. */ of?: string; added?: boolean; x: number; y: number; w: number }
export interface Entity { id: string; name: string; x: number; y: number; w: number; h: number; pen: Pen; weak: boolean; added?: boolean; rows: Row[]; near: string }
export interface Line { d: string; total: boolean; badge?: { x: number; y: number; text: string } }
export interface Slip { name: string; added?: boolean; x: number; y: number; w: number }
export interface Relationship { id: string; label: string; x: number; y: number; w: number; identifying: boolean; added?: boolean; lines: Line[]; attributes: Slip[]; stem: string; near: string }
export interface Specialisation { id: string; letter: 'd' | 'o'; x: number; y: number; added?: boolean; lines: Line[]; near: string }
export type Eer = ReturnType<typeof eer>;

const across = (side: Side) => side === 'left' || side === 'right';
const opposite: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

function layEntity(name: string, def: EntityDef): Omit<Entity, 'near'> {
  const rows: Omit<Row, 'x' | 'y' | 'w'>[] = (def.attributes ?? []).map(whole).flatMap((a) => [
    { name: a.name, kind: a.kind, added: a.added },
    ...(a.parts ?? []).map(whole).map((part, i, parts) => ({ name: part.name, kind: 'part' as const, of: a.name, last: i === parts.length - 1, added: part.added })),
  ]);
  const columns = def.columns ?? 1;
  const long = Math.max(name.length * 16 + 36, ...rows.map((r) => (r.name.length * 9.6 + (r.kind === 'part' ? 82 : 60)) * columns));
  const w = def.width ?? Math.max(200, Math.ceil(long / 10) * 10);
  const tall = Math.ceil(rows.length / columns);
  const x = def.at[0] - w / 2;
  const y = def.at[1];
  return {
    id: `e:${name}`, name, x, y, w, h: HEAD + (rows.length ? tall * ROW + 2 * PAD : 0), pen: def.pen ?? 'gray', weak: !!def.weak, added: def.added,
    rows: rows.map((r, i) => ({ ...r, x: x + 24 + Math.floor(i / tall) * ((w - 12) / columns), y: y + HEAD + PAD + (i % tall) * ROW + ROW / 2, w: (w - 12) / columns - 8 })),
  };
}

/** About how wide a name is in Source Serif, 19px. */
export function wide(name: string, bold = true) {
  const sum = [...name].reduce((sum, c) => sum + (/[ijl]/.test(c) ? 6.5 : /[ft ]/.test(c) ? 7 : /[rsz]/.test(c) ? 9.3 : /[bdhknpqu]/.test(c) ? 12.2 : /[mwA-Z]/.test(c) ? 17 : 10.7), 0);
  return Math.round(bold ? sum : sum * 0.93);
}

/** The dashes under a partial key, clear of the letters: an underline in SVG runs through their tails. (x, y) is where the text starts. */
export const dashes = (name: string, x: number, y: number) => `M${x} ${y + 6.4}h${wide(name)}`;

/** A line through these points, with round corners. */
export function path(points: Point[], round = BEND) {
  let d = `M${points[0].join(' ')}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const toward = (p: Point) => {
      const far = Math.hypot(p[0] - b[0], p[1] - b[1]);
      if (!far) return b.join(' ');
      const r = Math.min(round, far / 2);
      return [b[0] + ((p[0] - b[0]) / far) * r, b[1] + ((p[1] - b[1]) / far) * r].join(' ');
    };
    d += `L${toward(a)}Q${b.join(' ')} ${toward(c)}`;
  }
  return `${d}L${points.at(-1)!.join(' ')}`;
}

/** From a side of the entity to a corner of the diamond, with as few bends as it takes. */
function route(e: Omit<Entity, 'near'>, [cx, cy]: Point, w: number, o: LinkOptions): Point[] {
  const beside = cy > e.y + 12 && cy < e.y + e.h - 12;
  const above = cx > e.x + 12 && cx < e.x + e.w - 12;
  const from: Side = o.from ?? (above && !beside ? (cy < e.y ? 'top' : 'bottom') : cx < e.x + e.w / 2 ? 'left' : 'right');
  const start: Point = across(from)
    ? [from === 'left' ? e.x : e.x + e.w, o.shift === undefined && beside ? cy : e.y + e.h / 2 + (o.shift ?? 0)]
    : [o.shift === undefined && above ? cx : e.x + e.w / 2 + (o.shift ?? 0), from === 'top' ? e.y : e.y + e.h];
  const straight = Math.abs(across(from) ? start[1] - cy : start[0] - cx) < 1;
  const into: Side = o.into ?? (straight || o.bend !== undefined ? opposite[from] : across(from) ? (cy < start[1] ? 'bottom' : 'top') : cx < start[0] ? 'right' : 'left');
  const end: Point = { left: [cx - w / 2, cy], right: [cx + w / 2, cy], top: [cx, cy - DIAMOND / 2], bottom: [cx, cy + DIAMOND / 2] }[into] as Point;

  if (across(from) !== across(into)) return [start, across(from) ? [end[0], start[1]] : [start[0], end[1]], end];
  if (straight && from !== into) return [start, end];
  const i = across(from) ? 0 : 1; // the way it leaves
  const out = from === 'left' || from === 'top' ? -1 : 1;
  const bend = o.bend ?? (from === into ? (out < 0 ? Math.min(start[i], end[i]) : Math.max(start[i], end[i])) + out * 44 : (start[i] + end[i]) / 2);
  return i === 0 ? [start, [bend, start[1]], [bend, end[1]], end] : [start, [start[0], bend], [end[0], bend], end];
}

/** The thin line from the diamond to its attributes: a bracket along their side, so it never runs under one. */
function bracket([cx, cy]: Point, w: number, slips: Slip[]) {
  if (!slips.length) return '';
  const middles = slips.map((s) => s.y + SLIP / 2);
  const above = middles[0] < cy;
  const [one] = slips;
  if (slips.length === 1 && Math.abs(middles[0] - cy) > DIAMOND / 2 && cx > one.x + 10 && cx < one.x + one.w - 10) {
    return `M${cx} ${cy + (above ? -1 : 1) * DIAMOND / 2}V${above ? one.y + SLIP : one.y}`;
  }
  // On the left of the attributes, or on their right when they are left of the diamond.
  const left = slips.every((s) => s.x + s.w < cx - w / 2);
  const side = left ? Math.max(...slips.map((s) => s.x + s.w)) + 14 : Math.min(...slips.map((s) => s.x)) - 14;
  const off = Math.abs(side - cx);
  const inside = off < w / 2; // over or under the diamond: it starts on the edge there, otherwise at the corner
  const start: Point = inside ? [side, cy + (above ? -1 : 1) * (1 - off / (w / 2)) * DIAMOND / 2] : [cx + (left ? -1 : 1) * w / 2, cy];
  return slips.map((s, i) => {
    const end: Point = [left ? s.x + s.w : s.x, middles[i]];
    if (inside) return path([start, [side, middles[i]], end], 8);
    return Math.abs(middles[i] - cy) < 1 ? path([start, end]) : path([start, [side, cy], [side, middles[i]], end], 8);
  }).join('');
}

/** The number sits on the line, close to its entity. */
function badge([a, b]: Point[], text: string) {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = Math.min(34, far / 2) / far;
  return { x: a[0] + (b[0] - a[0]) * at, y: a[1] + (b[1] - a[1]) * at, text };
}

export function eer<E extends string>(def: EerDef<E>) {
  const boxes = new Map(Object.entries<EntityDef>(def.entities).map(([name, e]) => [name, layEntity(name, e)]));
  const find = (name: string, by: string) => {
    const box = boxes.get(name);
    if (!box) throw new Error(`EER: "${by}" points to "${name}", but there is no such entity. There are: ${[...boxes.keys()].join(', ')}.`);
    return box;
  };

  const relationships = Object.entries<RelationshipDef<E>>(def.relationships ?? {}).map(([name, r]): Relationship => {
    const [x, y] = r.at;
    const label = r.label ?? name;
    const w = Math.max(116, Math.round(label.length * 8.6 + 72));
    const attributes = (r.attributes ?? []).map(whole).map((a, i, all): Slip => {
      const wide = a.name.length * 9.2 + 34;
      const [dx, dy] = r.attributesAt ?? [all.length > 1 ? 44 - w / 2 : -wide / 2, DIAMOND / 2 + 16];
      return { name: a.name, added: a.added, x: x + dx, y: y + dy + i * 36, w: wide };
    });
    const lines = r.links.map(([to, cardinality, o = {}]): Line => {
      const points = route(find(to, name), r.at, w, o);
      return { d: path(points), total: !!o.total, badge: badge(points, cardinality) };
    });
    return { id: `r:${name}`, label, x, y, w, identifying: !!r.identifying, added: r.added, lines, attributes, stem: bracket(r.at, w, attributes), near: [`r:${name}`, ...r.links.map(([to]) => `e:${to}`)].join(' ') };
  });

  const specialisations = (def.specialisations ?? []).map((s): Specialisation => {
    const [x, y] = s.at;
    const id = `s:${s.of}`;
    const top = find(s.of, 'a specialisation');
    const subs = s.into.map((name) => find(name, `specialisation of ${s.of}`));
    // Down to one level, along it, and down to each of them.
    const level = (y + 26 + Math.min(...subs.map((e) => e.y))) / 2;
    return {
      id, letter: s.kind === 'disjoint' ? 'd' : 'o', x, y, added: s.added,
      lines: [
        { d: path([[x, top.y + top.h], [x, y - 26]]), total: !!s.total },
        ...subs.map((e) => {
          const cx = e.x + e.w / 2;
          return { d: path(Math.abs(cx - x) < 1 ? [[x, y + 26], [x, e.y]] : [[x, y + 26], [x, level], [cx, level], [cx, e.y]]), total: false };
        }),
      ],
      near: [id, `e:${s.of}`, ...s.into.map((name) => `e:${name}`)].join(' '),
    };
  });

  // What stays bright when you point at an entity: all it is linked to.
  const entities = [...boxes.values()].map((e): Entity => ({
    ...e,
    near: [...new Set([e.id, ...[...relationships, ...specialisations].filter((r) => r.near.split(' ').includes(e.id)).flatMap((r) => r.near.split(' '))])].join(' '),
  }));

  const groups = Object.entries(def.groups ?? {}).map(([name, g]) => ({ name, ...g }));
  const marked = [...entities, ...relationships, ...specialisations].some((e) => e.added); // then the legend says what the pen means
  return { size: def.size, groups, entities, relationships, specialisations, legend: def.legend, marked };
}

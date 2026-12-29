// Small helpers for reading and checking submitted forms.
import { SUBTYPES } from './subtypes';
import type { ComponentInput } from './queries';
import type { Kind } from './queries';

export const text = (f: FormData, key: string, max = 255) => String(f.get(key) ?? '').trim().slice(0, max);
export const optional = (f: FormData, key: string, max = 255) => text(f, key, max) || null;

export function whole(f: FormData, key: string): number | null {
  const v = text(f, key, 12);
  return /^-?\d+$/.test(v) ? Number(v) : null;
}

export function decimal(f: FormData, key: string): number | null {
  const v = text(f, key, 20);
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null;
}

/** The submitted text fields as plain strings, to put back in the form after an error. */
export function draftOf(f: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === 'string') out[k] = v;
  return out;
}

/** "a, b ,A" -> ['a', 'b'] (trimmed, no empties, no repeats ignoring case). */
export function parseBrands(raw: string): string[] {
  const seen = new Set<string>();
  const brands: string[] = [];
  for (const part of raw.split(',')) {
    const b = part.trim().slice(0, 60);
    if (b && !seen.has(b.toLowerCase())) {
      seen.add(b.toLowerCase());
      brands.push(b);
    }
  }
  return brands;
}

export interface Choices {
  categoryIds: Set<number>;
  componentIds: Set<number>;
}

/** The fields every part has, whatever its subtype. */
export function parseComponent(f: FormData, ok: Choices, selfId?: number): { value?: ComponentInput; errors: string[] } {
  const errors: string[] = [];

  const name = text(f, 'name', 120);
  if (!name) errors.push('Give the part a name.');

  const price = decimal(f, 'price');
  if (price === null || price < 0 || price > 99999999.99) errors.push('Price must be a number from 0 to 99,999,999.99.');

  const category_id = whole(f, 'category_id');
  if (category_id === null || !ok.categoryIds.has(category_id)) errors.push('Pick a category.');

  const altRaw = text(f, 'alternative_of', 12);
  let alternative_of: number | null = null;
  if (altRaw) {
    alternative_of = whole(f, 'alternative_of');
    if (alternative_of === null || !ok.componentIds.has(alternative_of)) errors.push('Pick an existing part as the alternative, or leave it empty.');
    else if (alternative_of === selfId) errors.push('A part cannot be its own alternative.');
  }

  // The datasheet is rendered as a link, so only web addresses are accepted.
  const datasheet = optional(f, 'datasheet', 255);
  if (datasheet && !/^https?:\/\//i.test(datasheet)) errors.push('The datasheet must be a web address starting with http:// or https://.');

  if (errors.length > 0) return { errors };
  return {
    errors,
    value: {
      name,
      price: Math.round(price! * 100) / 100,
      description: optional(f, 'description', 2000),
      package: optional(f, 'package', 40),
      datasheet,
      category_id: category_id!,
      alternative_of,
    },
  };
}

/** The columns of one subtype table, checked against that column's range. */
export function parseSubtype(f: FormData, kind: Kind): { values?: Record<string, string | number>; errors: string[] } {
  const errors: string[] = [];
  const values: Record<string, string | number> = {};
  for (const field of SUBTYPES[kind].fields) {
    if (field.type === 'text') {
      const v = text(f, field.name, field.max);
      if (!v) errors.push(`${field.label} is required.`);
      values[field.name] = v;
    } else {
      const v = field.type === 'int' ? whole(f, field.name) : decimal(f, field.name);
      if (v === null || v < 0 || v > field.max) errors.push(`${field.label} must be a number from 0 to ${field.max}.`);
      values[field.name] = v ?? 0;
    }
  }
  return errors.length > 0 ? { errors } : { values, errors };
}

// Small helpers for reading and checking submitted forms.
import { SUBTYPES } from './subtypes';
import type { DB_TComponentInput } from '../queries';
import type { DB_TKind } from '../queries';

export const text = (f: FormData, key: string, max = 255) => String(f.get(key) ?? '').trim().slice(0, max);
export const optional = (f: FormData, key: string, max = 255) => text(f, key, max) || null;

/** A text with more lines. A form sends every line break as \r\n, but the browser counts it as one letter, so we do too. */
export const paragraph = (f: FormData, key: string, max: number) => String(f.get(key) ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);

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

/**
 * A phone number as + and digits, or null if it isn't one. A number without a country code is Bangladeshi:
 * "01712-345678", "8801712345678" and "+880 1712 345678" all give "+8801712345678".
 */
export function parsePhone(raw: string): string | null {
  if (!/^\+?[0-9 ()-]+$/.test(raw)) return null;
  const phone = raw.replace(/[ ()-]/g, '')
    .replace(/^00/, '+')
    .replace(/^0/, '+880')
    .replace(/^880/, '+880')
    .replace(/^\+8800/, '+880');
  const valid = phone.startsWith('+880') ? /^\+880(1\d{9}|[2-9]\d{6,9})$/ : /^\+[1-9]\d{7,14}$/;
  return valid.test(phone) ? phone : null;
}

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
const USERNAME = /^[a-z0-9][a-z0-9._]{2,29}$/;

export interface Registration {
  first_name: string;
  last_name: string | null;
  username: string;
  email: string;
  password: string;
}

export function parseRegistration(f: FormData): { value?: Registration; errors: string[] } {
  const errors: string[] = [];

  const first_name = text(f, 'first_name');
  const last_name = optional(f, 'last_name');
  if (!first_name) errors.push('Fill in your first name.');
  if (first_name.length > 50 || (last_name ?? '').length > 50) errors.push('Names can have up to 50 characters.');

  // No "@", so a username can never look like somebody's email.
  const username = text(f, 'username').toLowerCase();
  if (!USERNAME.test(username)) errors.push('The username must have 3 to 30 letters, digits, dots or underscores, starting with a letter or digit.');

  // Lowercase, so Rey@x.com and rey@x.com are one account.
  const email = text(f, 'email').toLowerCase();
  if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email address, up to 100 characters.');

  // Taken exactly as typed: spaces count, and nothing is cut off.
  const password = String(f.get('password') ?? '');
  // The dev mode override on /register lifts the minimum. It only weakens the account being made, and gives no role.
  const min = f.get('override') === 'on' ? 1 : PASSWORD_MIN;
  if (password.length < min || password.length > PASSWORD_MAX) errors.push(`The password must have ${min} to ${PASSWORD_MAX} characters.`);
  else if (password !== String(f.get('password_again') ?? '')) errors.push('The two passwords are different.');

  return errors.length > 0 ? { errors } : { value: { first_name, last_name, username, email, password }, errors };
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
export function parseComponent(f: FormData, ok: Choices, selfId?: number): { value?: DB_TComponentInput; errors: string[] } {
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
export function parseSubtype(f: FormData, kind: DB_TKind): { values?: Record<string, string | number>; errors: string[] } {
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

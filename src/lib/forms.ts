






import type { DB_TComponentInput, DB_TKind }   from '../sql.queries';       // import "type" ==> only the declarations, nothing is loaded while the code runs
import { SUBTYPES }                            from '../sql.queries';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  FORMS:  reading and checking what people send        │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. Somebody presses the button of a form, and the page gets a FormData. Everything in there is text.
 * 2. text(), whole(), decimal()... take one field out of it.
 * 3. The parse...() functions check a whole form. They give back the values, or all the sentences about what is wrong.
 *
 * The browser checks the forms too, but anybody can skip that. So we never believe what comes in, and check it all again.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type FORM_TResult<T> = {
    value?: T;                                              // missing ==> something was wrong
    errors: string[];                                       // sentences for the visitor
};

export type FORM_TSubtypeValues = Record<string, string | number>;

export type FORM_TSubtypeResult = {
    values?: FORM_TSubtypeValues;                           // missing ==> something was wrong
    errors:  string[];
};

export type FORM_TRegistration = {
    first_name: string;
    last_name:  null | string;
    username:   string;
    email:      string;
    password:   string;
};

export type FORM_TChoices = {                               // what really exists, so nobody can send us an id that doesn't
    categoryIds:  Set<number>;
    componentIds: Set<number>;
};




// ══════════════════════════════════════════════
// MARK: - One field

const WHOLE:   RegExp = /^-?\d+$/;
const DECIMAL: RegExp = /^-?\d+(\.\d+)?$/;

/* null ==> it doesn't look like a number */
function to_number(typed: string, pattern: RegExp): null | number { return pattern.test(typed) ? Number(typed) : null; }

/* A form sends every new line as \r\n, but the browser counts it as one letter. So paragraph() counts it as one too. */
export function text     (form: FormData, key: string, max: number = 255): string         { return String(form.get(key) ?? '').trim().slice(0, max);                         }
export function paragraph(form: FormData, key: string, max: number):       string         { return String(form.get(key) ?? '').replace(/\r\n/g, '\n').trim().slice(0, max); }
export function optional (form: FormData, key: string, max: number = 255): null | string  { return text(form, key, max) || null;                                             }
export function whole    (form: FormData, key: string):                    null | number  { return to_number(text(form, key, 12), WHOLE);                                    }
export function decimal  (form: FormData, key: string):                    null | number  { return to_number(text(form, key, 20), DECIMAL);                                  }

/* Everything they typed. After an error we put it back into the form, so they don't have to type it again. */
export function draftOf(form: FormData): Record<string, string>
{
    const draft: Record<string, string> = {};

    for (const [key, value] of form.entries()) {
        if (typeof value === 'string') draft[key] = value;  // the others are files
    }
    return draft;
}




// ══════════════════════════════════════════════
// MARK: - Phone numbers

const PHONE_LETTERS:    RegExp = /^\+?[0-9 ()-]+$/;
const PHONE_BANGLADESH: RegExp = /^\+880(1\d{9}|[2-9]\d{6,9})$/;            // mobile | landline
const PHONE_OTHER:      RegExp = /^\+[1-9]\d{7,14}$/;

/*
 * + and digits, null ==> it isn't a phone number. If there is no country code, it's a number from Bangladesh.
 *
 *      01712-345678        ==>  +8801712345678
 *      8801712345678       ==>  +8801712345678
 *      +880 1712 345678    ==>  +8801712345678
 */
export function parsePhone(raw: string): null | string
{
    if (!PHONE_LETTERS.test(raw)) return null;

    const phone: string = raw
        .replace(/[ ()-]/g,  '')
        .replace(/^00/,      '+')
        .replace(/^0/,       '+880')
        .replace(/^880/,     '+880')
        .replace(/^\+8800/,  '+880');

    const pattern: RegExp = phone.startsWith('+880') ? PHONE_BANGLADESH : PHONE_OTHER;

    if (pattern.test(phone)) return phone;
    else                     return null;
}




// ══════════════════════════════════════════════
// MARK: - Making an account

export const PASSWORD_MIN: number = 8;
export const PASSWORD_MAX: number = 128;

const NAME_MAX:  number = 50;
const EMAIL_MAX: number = 100;

const USERNAME: RegExp = /^[a-z0-9][a-z0-9._]{2,29}$/;                      // no "@", so a username can never look like somebody's email
const EMAIL:    RegExp = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseRegistration(form: FormData): FORM_TResult<FORM_TRegistration>
{
    const first_name:     string        = text(form, 'first_name');
    const last_name:      null | string = optional(form, 'last_name');
    const username:       string        = text(form, 'username').toLowerCase();
    const email:          string        = text(form, 'email').toLowerCase();                // so Rey@x.com and rey@x.com are one account
    const password:       string        = String(form.get('password')       ?? '');         // exactly as they typed it. Spaces count, and we don't cut anything off
    const password_again: string        = String(form.get('password_again') ?? '');

    // The dev mode switch on /register allows short passwords. It only makes the new account weaker, it doesn't give anybody a role.
    const password_min: number   = (form.get('override') === 'on') ? 1 : PASSWORD_MIN;
    const errors:       string[] = [];

    if (first_name === '')                                                       errors.push('Fill in your first name.');
    if (first_name.length > NAME_MAX || (last_name ?? '').length > NAME_MAX)     errors.push('Names can have up to 50 characters.');
    if (!USERNAME.test(username))                                                errors.push('The username must have 3 to 30 letters, digits, dots or underscores, starting with a letter or digit.');
    if (email.length > EMAIL_MAX || !EMAIL.test(email))                          errors.push('Enter a valid email address, up to 100 characters.');

    if      (password.length < password_min || password.length > PASSWORD_MAX)   errors.push(`The password must have ${password_min} to ${PASSWORD_MAX} characters.`);
    else if (password !== password_again)                                        errors.push('The two passwords are different.');

    if (errors.length > 0) return { errors: errors };

    return {
        value: {
            first_name: first_name,
            last_name:  last_name,
            username:   username,
            email:      email,
            password:   password,
        },
        errors: errors,
    };
}




// ══════════════════════════════════════════════
// MARK: - Companies

export const COMPANY_MAX: number = 100;                     // same as company.name

/* "a, b ,A"  ==>  ['a', 'b'].  Nothing empty, and nothing twice. "A" and "a" are the same brand. */
export function parseBrands(raw: string): string[]
{
    const seen:   Set<string> = new Set<string>();
    const brands: string[]    = [];

    for (const part of raw.split(',')) {
        const brand: string = part.trim().slice(0, COMPANY_MAX).trim();
        const lower: string = brand.toLowerCase();

        if (brand === '' || seen.has(lower)) continue;

        seen.add(lower);
        brands.push(brand);
    }
    return brands;
}




// ══════════════════════════════════════════════
// MARK: - Parts

const PRICE_MAX: number = 99999999.99;                      // same as component.price

/* What every part has, whatever kind it is. selfId ==> the part we are editing, missing ==> it's a new one. */
export function parseComponent(form: FormData, choices: FORM_TChoices, selfId?: number): FORM_TResult<DB_TComponentInput>
{
    const name:            string        = text    (form, 'name', 120);
    const price:           null | number = decimal (form, 'price');
    const category_id:     null | number = whole   (form, 'category_id');
    const has_alternative: boolean       = text    (form, 'alternative_of', 12) !== '';
    const alternative_of:  null | number = whole   (form, 'alternative_of');
    const datasheet:       null | string = optional(form, 'datasheet', 255);

    const errors: string[] = [];

    if (name === '')                                                    errors.push('Give the part a name.');
    if (price === null || price < 0 || price > PRICE_MAX)               errors.push('Price must be a number from 0 to 99,999,999.99.');
    if (category_id === null || !choices.categoryIds.has(category_id))  errors.push('Pick a category.');

    if (has_alternative) {
        if      (alternative_of === null || !choices.componentIds.has(alternative_of)) errors.push('Pick an existing part as the alternative, or leave it empty.');
        else if (alternative_of === selfId)                                            errors.push('A part cannot be its own alternative.');
    }

    // The page makes a link out of it. So only web addresses, a javascript: link would run code.
    if (datasheet !== null && !/^https?:\/\//i.test(datasheet))         errors.push('The datasheet must be a web address starting with http:// or https://.');

    if (errors.length > 0) return { errors: errors };

    return {
        value: {
            name:           name,
            price:          Math.round(price! * 100) / 100,                 // ! ==> not null, otherwise there was an error above
            description:    optional(form, 'description', 2000),
            package:        optional(form, 'package', 40),
            datasheet:      datasheet,
            category_id:    category_id!,
            alternative_of: alternative_of,
            brand:          optional(form, 'brand',        COMPANY_MAX),
            manufacturer:   optional(form, 'manufacturer', COMPANY_MAX),
        },
        errors: errors,
    };
}

/* The two columns that only this kind of part has. SUBTYPES says how big they can be. */
export function parseSubtype(form: FormData, kind: DB_TKind): FORM_TSubtypeResult
{
    const values: FORM_TSubtypeValues = {};
    const errors: string[]            = [];

    for (const field of SUBTYPES[kind].fields) {
        if (field.type === 'text') {
            const typed: string = text(form, field.name, field.max);

            if (typed === '') errors.push(`${field.label} is required.`);
            values[field.name] = typed;
        }
        else {
            const typed: null | number = (field.type === 'int') ? whole(form, field.name) : decimal(form, field.name);

            if (typed === null || typed < 0 || typed > field.max) errors.push(`${field.label} must be a number from 0 to ${field.max}.`);
            values[field.name] = typed ?? 0;
        }
    }

    if (errors.length > 0) return { errors: errors };
    else                   return { values: values, errors: errors };
}

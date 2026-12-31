






import type { DB_TFilters, DB_TFoundPart, DB_TKind, DB_TSortKey }   from '../sql.queries';      // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_isSortKey, KINDS, SUBTYPES }                           from '../sql.queries';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  FILTERS:  what somebody picked, from the address     │
 * └───────────────────────────────────────────────────────┘
 *
 *      ?kind=Capacitor&voltage=25&max=50&stock=in&sort=price-asc
 *
 *      kind, package               only these
 *      min, max                    the price
 *      stock=in                    only what's in stock
 *      lowest=1                    only parts that were never cheaper
 *      resistance, voltage ...     the two columns of that kind. They don't count without a kind
 *      sort                        see DB_TSortKey
 *
 * The filters are in the address, so a filtered list can be bookmarked or sent to somebody.
 * But then anybody can also type anything there. What makes no sense is ignored, like it wasn't there.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type FILTER_TTally = {
    label:  string;
    counts: Map<number, number>;                            // component_id ==> the number
};




// ══════════════════════════════════════════════
// MARK: - Helpers

const NUMBER:   RegExp = /^\d{1,12}(\.\d{1,8})?$/;          // no minus, no 1e9
const TEXT_MAX: number = 80;                                // letters, more than that is cut off

/* '' ==> not picked, or picked "Any" */
function text_read(params: URLSearchParams, key: string): string { return (params.get(key) ?? '').trim().slice(0, TEXT_MAX); }

/* null ==> empty, or not a number. Number('') would be 0, and "at most 0 taka" finds nothing. */
function number_read(params: URLSearchParams, key: string): null | number
{
    const typed: string = text_read(params, key);

    if (NUMBER.test(typed)) return Number(typed);
    else                    return null;
}

function kind_read(params: URLSearchParams): null | DB_TKind
{
    const typed: string = text_read(params, 'kind');

    for (const kind of KINDS) {
        if (kind === typed) return kind;
    }
    return null;
}

function specs_read(params: URLSearchParams, kind: null | DB_TKind): Record<string, number | string>
{
    const specs: Record<string, number | string> = {};
    if (kind === null) return specs;

    for (const field of SUBTYPES[kind].fields) {
        const value: null | number | string = (field.type === 'text') ? text_read(params, field.name) : number_read(params, field.name);

        if (value !== null && value !== '') specs[field.name] = value;
    }
    return specs;
}




// ══════════════════════════════════════════════
// MARK: - Actual Filters

export function filters_read(params: URLSearchParams): DB_TFilters
{
    const kind: null | DB_TKind = kind_read(params);
    let   min:  null | number   = number_read(params, 'min');
    let   max:  null | number   = number_read(params, 'max');

    if (min !== null && max !== null && min > max) [min, max] = [max, min];         // typed the wrong way around

    return {
        kind:      kind,
        package:   text_read(params, 'package') || null,
        price_min: min,
        price_max: max,
        in_stock:  params.get('stock')  === 'in',
        lowest:    params.get('lowest') === '1',
        specs:     specs_read(params, kind),
    };
}

export function sort_read(params: URLSearchParams, fallback: DB_TSortKey): DB_TSortKey
{
    const sort: null | string = params.get('sort');

    if (G12_isSortKey(sort)) return sort;
    else                     return fallback;
}

/* Is anything picked? The sorting doesn't count, it never hides a part. */
export function filters_any(filters: DB_TFilters): boolean
{
    return filters.kind      !== null
        || filters.package   !== null
        || filters.price_min !== null
        || filters.price_max !== null
        || filters.in_stock
        || filters.lowest;
}

/* The number that the list is sorted by, as one more column of the table. undefined ==> the table shows it already, like the price. */
export function tally_make(parts: DB_TFoundPart[], sort: DB_TSortKey): undefined | FILTER_TTally
{
    if (sort !== 'sold' && sort !== 'used') return undefined;

    const counts: Map<number, number> = new Map<number, number>();

    for (const part of parts) {
        counts.set(part.component_id, sort === 'sold' ? part.sold : part.used_in);
    }
    return { label: sort === 'sold' ? 'Sold' : 'Projects', counts: counts };
}








import type * as astro        from 'astro';                // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TVoucher }   from '../sql.queries';
import { G12_find_Voucher }   from '../sql.queries';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  VOUCHER:  the code that is applied in the cart       │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. The customer types a code in /cart. keepVoucher() saves it in a cookie.
 * 2. Every time /cart or /cart/checkout opens, appliedVoucher() reads the cookie and asks the database about the code again.
 * 3. Checkout saves the code on the order, and dropVoucher() deletes the cookie.
 *
 * The cookie is only a code. If it's valid, and how much it takes off, always comes from the database.
 */


// ══════════════════════════════════════════════
// MARK: - Types

type VOUCHER_TContext = Pick<astro.APIContext, 'cookies' | 'url'>;          // only what we need, so a page can give us its whole Astro
type VOUCHER_TCookies = Pick<astro.APIContext, 'cookies'>;

export type VOUCHER_TApplied = {                            // both missing ==> no code was applied
    voucher?: DB_TVoucher;
    problem?: string;                                       // a sentence for the customer, why their code was taken off
};




// ══════════════════════════════════════════════
// MARK: - The cookie

const COOKIE:  string = 'voucher';
const PATH:    string = '/cart';                            // the browser also sends it to /cart/checkout
const SECONDS: number = 7 * 24 * 60 * 60;                   // a week

export function keepVoucher(context: VOUCHER_TContext, code: string): void
{
    context.cookies.set(COOKIE, code, {
        path:     PATH,
        httpOnly: true,                                     // scripts on the page can't read it
        sameSite: 'lax',
        secure:   context.url.protocol === 'https:',
        maxAge:   SECONDS,
    });
}

export function dropVoucher(context: VOUCHER_TCookies): void
{
    context.cookies.delete(COOKIE, { path: PATH });
}




// ══════════════════════════════════════════════
// MARK: - Checking it

/* The applied voucher. If it doesn't work anymore we take it off, and problem says why. */
export async function appliedVoucher(context: VOUCHER_TCookies): Promise<VOUCHER_TApplied>
{
    const code: undefined | string = context.cookies.get(COOKIE)?.value;
    if (!code) return {};

    const voucher: undefined | DB_TVoucher = await G12_find_Voucher(code);
    if (voucher !== undefined && !voucher.expired) return { voucher: voucher };

    dropVoucher(context);

    if (voucher === undefined) return { problem: 'That voucher no longer exists, so it was taken off.' };
    else                       return { problem: `The voucher ${voucher.code} has expired, so it was taken off.` };
}

// The voucher applied in the cart. The code stays in a cookie until checkout saves it on an order.
// It is only a code: whether it is valid and what it is worth is looked up again every time.
import type { APIContext } from 'astro';
import { findVoucher } from '../queries';

type Context = Pick<APIContext, 'cookies' | 'url'>;
const COOKIE = 'voucher';
const PATH = '/cart'; // also sent to /cart/checkout

export function keepVoucher({ cookies, url }: Context, code: string) {
  cookies.set(COOKIE, code, {
    path: PATH, httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 7 * 24 * 60 * 60,
  });
}
export const dropVoucher = ({ cookies }: Pick<Context, 'cookies'>) => cookies.delete(COOKIE, { path: PATH });

/** The applied voucher. One that no longer works is taken off, and problem says why. */
export async function appliedVoucher(context: Pick<Context, 'cookies'>) {
  const code = context.cookies.get(COOKIE)?.value;
  if (!code) return {};
  const voucher = await findVoucher(code);
  if (voucher && !voucher.expired) return { voucher };
  dropVoucher(context);
  return { problem: voucher ? `The voucher ${voucher.code} has expired, so it was taken off.` : 'That voucher no longer exists, so it was taken off.' };
}

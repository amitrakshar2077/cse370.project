






import type * as astro                    from 'astro';
import type { DB_TActor, DB_TCartAdded }  from '../../sql.queries';

import { G12_addTo_Cart, G12_get_Part }   from '../../sql.queries';
import { cartRefusal }                    from '../../lib/format';
import { localPath }                      from '../../lib/session';
import { whole }                          from '../../lib/forms';






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  /cart/add:  the "Add" button in a list of parts      │
 * └───────────────────────────────────────────────────────┘
 *
 * PartTable and PartTray send their form here. It adds one piece, or as many as a tutorial needs.
 * The part's own page (/component/17) doesn't use this, it has its own form with a quantity.
 *
 * There are two kinds of answers:
 *      1. With scripts, src/lib/add-to-cart.ts asks for JSON. The page stays where it is, and the button shows what we said.
 *      2. Without scripts, the browser wants a page. So we send it back to the list it came from (next).
 */


// ══════════════════════════════════════════════
// MARK: - Helpers

const QUANTITY_MAX: number = 999;

function refuse(status: number, error: string): Response { return Response.json({ error: error }, { status: status }); }




// ══════════════════════════════════════════════
// MARK: - Actual /cart/add

export async function POST(context: astro.APIContext): Promise<Response>
{
    const actor: null | DB_TActor = context.locals.actor;
    const form:  FormData         = await context.request.formData();

    const wants_json: boolean       = context.request.headers.get('accept') === 'application/json';
    const id:         null | number = whole(form, 'component_id');
    const quantity:   null | number = form.has('quantity') ? whole(form, 'quantity') : 1;
    const next:       string        = localPath(form.get('next'));                  // only a page of our own site

    if (actor === null) {
        const login: string = '/login?next=' + encodeURIComponent(next);
        return wants_json ? Response.json({ login: login }, { status: 401 }) : context.redirect(login, 303);
    }
    if (!actor.is_customer)                                               return refuse(403, 'Only customer accounts have a cart.');
    if (id === null || id < 1 || (await G12_get_Part(id)) === undefined)  return refuse(404, 'No such part.');
    if (quantity === null || quantity < 1 || quantity > QUANTITY_MAX)     return refuse(400, 'The quantity must be from 1 to 999.');

    const result: DB_TCartAdded = await G12_addTo_Cart(actor.user_id, id, quantity);

    if (!wants_json)  return context.redirect(result.added ? next : `/component/${id}`, 303);
    if (result.added) return Response.json({ inCart: result.inCart });
    return                   refuse(409, cartRefusal(result));                      // not enough in stock
}

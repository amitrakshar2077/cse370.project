// Adds a part from a list of parts (PartTable, PartTray): one piece, or as many as a tutorial needs. The part's own page has its own form, with a quantity.
// Their script (lib/add-to-cart.ts) asks for JSON and stays where it is; without scripts the browser is sent back to the list.
import type { APIRoute } from 'astro';
import { whole } from '../../lib/forms';
import { cartRefusal } from '../../lib/format';
import { addToCart, part } from '../../sql.queries';
import { localPath } from '../../lib/session';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const json = request.headers.get('accept') === 'application/json';
  const form = await request.formData();
  const id = whole(form, 'component_id');
  const quantity = form.has('quantity') ? whole(form, 'quantity') : 1;
  const next = localPath(form.get('next'));
  const { actor } = locals;

  if (!actor) {
    const login = `/login?next=${encodeURIComponent(next)}`;
    return json ? Response.json({ login }, { status: 401 }) : redirect(login, 303);
  }
  if (!actor.is_customer) return Response.json({ error: 'Only customer accounts have a cart.' }, { status: 403 });
  if (id === null || id < 1 || !(await part(id))) return Response.json({ error: 'No such part.' }, { status: 404 });

  if (quantity === null || quantity < 1 || quantity > 999) return Response.json({ error: 'The quantity must be from 1 to 999.' }, { status: 400 });

  const result = await addToCart(actor.user_id, id, quantity);
  if (!json) return redirect(result.added ? next : `/component/${id}`, 303);
  return result.added
    ? Response.json({ inCart: result.inCart })
    : Response.json({ error: cartRefusal(result) }, { status: 409 });
};

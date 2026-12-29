// Adds one piece of a part from a list of parts (PartTable). The part's own page has its own form, with a quantity.
// The script in PartTable asks for JSON and stays where it is; without scripts the browser is sent back to the list.
import type { APIRoute } from 'astro';
import { whole } from '../../lib/forms';
import { cartRefusal } from '../../lib/format';
import { addToCart, part } from '../../lib/queries';
import { localPath } from '../../lib/session';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const json = request.headers.get('accept') === 'application/json';
  const form = await request.formData();
  const id = whole(form, 'component_id');
  const next = localPath(form.get('next'));
  const { actor } = locals;

  if (!actor) {
    const login = `/login?next=${encodeURIComponent(next)}`;
    return json ? Response.json({ login }, { status: 401 }) : redirect(login, 303);
  }
  if (!actor.is_customer) return Response.json({ error: 'Only customer accounts have a cart.' }, { status: 403 });
  if (id === null || id < 1 || !(await part(id))) return Response.json({ error: 'No such part.' }, { status: 404 });

  const result = await addToCart(actor.user_id, id, 1);
  if (!json) return redirect(result.added ? next : `/component/${id}`, 303);
  return result.added
    ? Response.json({ inCart: result.inCart })
    : Response.json({ error: cartRefusal(result) }, { status: 409 });
};

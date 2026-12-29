// POST only: a link or an image on another site must not be able to log somebody out.
import type { APIRoute } from 'astro';
import { logOut } from '../lib/session';

export const POST: APIRoute = async (context) => {
  await logOut(context);
  return context.redirect('/', 303);
};

export const GET: APIRoute = (context) => context.redirect('/');

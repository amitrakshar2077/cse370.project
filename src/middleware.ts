// Works out who the visitor is acting as, once per request, and puts it on Astro.locals.actor.
// This reads the demo cookie set by /switch-user. Real login will replace this one file's lookup.
import { defineMiddleware } from 'astro:middleware';
import { actorById } from './lib/queries';

export const onRequest = defineMiddleware(async (context, next) => {
  const id = Number(context.cookies.get('demo_user')?.value);
  try {
    context.locals.actor = Number.isInteger(id) && id > 0 ? await actorById(id) : null;
  } catch {
    context.locals.actor = null; // database down: pages show their own error
  }
  return next();
});

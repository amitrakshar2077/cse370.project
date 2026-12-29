// Works out who is logged in, once per request, and puts it on Astro.locals.actor.
import { defineMiddleware } from 'astro:middleware';
import { currentActor } from './lib/session';

export const onRequest = defineMiddleware(async (context, next) => {
  try {
    context.locals.actor = await currentActor(context);
  } catch (err) {
    console.error(err);
    context.locals.actor = null; // database down: pages show their own error
  }
  return next();
});

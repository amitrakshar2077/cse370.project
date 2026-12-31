






import type * as astro      from 'astro';                   // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TActor }   from './sql.queries';
import { currentActor }     from './lib/session';






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  MIDDLEWARE: who is logged in?  (before every page)   │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. Somebody opens a page, say /cart. Astro runs on_each_request() first, the page has to wait.
 * 2. actor_find() reads the session cookie and asks the database whose session that is.
 * 3. We put that user into locals.actor. null ==> nobody is logged in.
 * 4. continue_to_page() lets Astro build the page, and the page reads Astro.locals.actor.
 *
 * The type of locals.actor is in src/env.d.ts
 */


// ══════════════════════════════════════════════
// MARK: - Helpers

/* Find the logged-in user. If the database is down, we say nobody is logged in, and the pages show their own error. */
async function actor_find(context: astro.APIContext): Promise<null | DB_TActor>
{
    try {
        return await currentActor(context);                 // keep the await, without it the catch below never sees the error
    }
    catch (error: unknown) {
        console.error(error);
        return null;
    }
}




// ══════════════════════════════════════════════
// MARK: - Astro middleware

async function on_each_request(context: astro.APIContext, continue_to_page: astro.MiddlewareNext): Promise<Response>
{
    context.locals.actor = await actor_find(context);
    return continue_to_page();
}

export const onRequest: astro.MiddlewareHandler = on_each_request;      // the name onRequest is from Astro, Fixed Value

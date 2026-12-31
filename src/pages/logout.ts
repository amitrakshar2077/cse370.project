






import type * as astro  from 'astro';
import { logOut }       from '../lib/session';






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  /logout:  ends the session, then shows the home page │
 * └───────────────────────────────────────────────────────┘
 *
 * Only a form can log you out (POST). A link or a picture is always a GET. So a link on some other website
 * can't log you out behind your back, it only opens the home page.
 */


export async function POST(context: astro.APIContext): Promise<Response>
{
    await logOut(context);
    return context.redirect('/', 303);                      // 303 ==> open the next page with a normal GET
}

export function GET(context: astro.APIContext): Response { return context.redirect('/'); }

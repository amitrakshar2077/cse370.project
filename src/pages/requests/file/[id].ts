






import type * as astro               from 'astro';
import type { DB_TTicketContent }    from '../../../sql.queries';
import { G12_get_TicketFile }        from '../../../sql.queries';






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  /requests/file/12:  one file of a ticket             │
 * └───────────────────────────────────────────────────────┘
 *
 * Only the customer of that ticket and the staff get it. For everybody else we say it doesn't exist,
 * so nobody can count through the numbers and find out which ones are real.
 */


export async function GET(context: astro.APIContext): Promise<Response>
{
    const actor: App.Locals['actor']           = context.locals.actor;
    const id:    string                        = context.params.id ?? '';
    const file:  undefined | DB_TTicketContent = actor !== null && /^\d{1,9}$/.test(id) ? await G12_get_TicketFile(Number(id), actor) : undefined;

    if (file === undefined) {
        return new Response('There is no such file.', { status: 404 });
    }

    const is_shown: boolean = file.type !== 'text/plain' && context.url.searchParams.has('download') === false;        // texts are downloaded, pictures and PDFs open in the tab
    const headers:  Headers = new Headers({
        'Content-Type':           file.type,
        'Content-Disposition':    `${is_shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name.replace(/['()*]/g, '_'))}`,
        'X-Content-Type-Options': 'nosniff',                // the browser must not guess another type, or a text could run as a page
        'Cache-Control':          'private, no-cache',      // after a logout, the next person on this PC must not see it
    });

    return new Response(new Uint8Array(file.content), { headers: headers });
}

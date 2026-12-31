






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  VIDEO:  links to tutorial videos                     │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. An educator pastes a link. parseVideoUrl() checks it, and gives back what we save.
 * 2. Somebody opens the tutorial. If youtubeId() finds an id in the link, the video plays on the page.
 *    For all the other sites the page only shows a link.
 */


// ══════════════════════════════════════════════
// MARK: - Settings

const URL_MAX:    number   = 255;                                           // same as tutorial.video_url
const PROTOCOLS:  string[] = ['http:', 'https:'];
const YOUTUBE:    string[] = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];

const HAS_PROTOCOL: RegExp = /^[a-z][a-z0-9+.-]*:/i;                        // https:   mailto:   javascript:
const PATH_WITH_ID: RegExp = /^\/(?:shorts|embed|live)\/([^/]+)/;           // /shorts/abc   /embed/abc   /live/abc
const YOUTUBE_ID:   RegExp = /^[\w-]{11}$/;




// ══════════════════════════════════════════════
// MARK: - Functions

/* The link as we save it, null ==> it isn't a web address. "youtu.be/abc" gets https:// in front. */
export function parseVideoUrl(raw: string): null | string
{
    const full: string = HAS_PROTOCOL.test(raw) ? raw : `https://${raw}`;

    if (/\s/.test(raw))      return null;
    if (!URL.canParse(full)) return null;

    const url: URL = new URL(full);

    if (!PROTOCOLS.includes(url.protocol))           return null;
    if (url.username !== '' || url.password !== '')  return null;           // https://name:password@site.com
    if (!url.hostname.includes('.'))                 return null;
    if (url.href.length > URL_MAX)                   return null;
    return url.href;
}

/* Where YouTube puts the id depends on the kind of link. */
function id_find(url: URL): undefined | null | string
{
    if (url.hostname === 'youtu.be')      return url.pathname.slice(1);                     // youtu.be/abc
    if (!YOUTUBE.includes(url.hostname))  return null;
    if (url.pathname === '/watch')        return url.searchParams.get('v');                 // youtube.com/watch?v=abc
    return url.pathname.match(PATH_WITH_ID)?.[1];
}

/* The id of the video, null ==> it isn't a YouTube video. */
export function youtubeId(link: string): null | string
{
    const id: undefined | null | string = id_find(new URL(link));

    if (id && YOUTUBE_ID.test(id)) return id;
    else                           return null;
}

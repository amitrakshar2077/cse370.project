// Links to tutorial videos.

/** A web address as it is saved, or null if it isn't one. "youtu.be/abc" gets https:// in front. */
export function parseVideoUrl(raw: string): string | null {
  const full = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  if (/\s/.test(raw) || !URL.canParse(full)) return null;
  const url = new URL(full);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !url.hostname.includes('.')) return null;
  return url.href.length <= 255 ? url.href : null; // the size of tutorial.video_url
}

const YOUTUBE = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];

/** The video's id if the link is a YouTube video, otherwise null. Only those play on the page. */
export function youtubeId(link: string): string | null {
  const url = new URL(link);
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1)
    : !YOUTUBE.includes(url.hostname) ? null
    : url.pathname === '/watch' ? url.searchParams.get('v')
    : url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

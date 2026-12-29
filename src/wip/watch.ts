// For people who can only look (a phone, a friend with the link): shows changes as they are made, without a reload.
// The dev server says when the list changed (wipList in astro.config.mjs). Coming back to the tab checks too, in case the connection dropped.
let last = 0;
async function update() {
  const mine = ++last;
  try {
    const answer = await fetch('/wip');
    if (!answer.ok) return;
    const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
    const fresh = page.getElementById('list');
    if (!fresh || mine !== last) return; // a newer answer is on its way
    fresh.querySelector('#compact')?.setAttribute('aria-pressed', String(!document.documentElement.classList.contains('full')));
    document.getElementById('list')!.replaceWith(document.adoptNode(fresh));
    document.getElementById('count')!.textContent = page.getElementById('count')!.textContent;
  } catch {} // the computer with the list is off or asleep: keep showing the last one
}
let timer = 0;
if (import.meta.hot) import.meta.hot.on('wip:list', () => { clearTimeout(timer); timer = window.setTimeout(update, 150); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });

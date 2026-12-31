// The sheets (Sheet.astro) fold and unfold in their real height, so everything below follows by itself.
// From PartFold.astro in .astro.220/src/340/v3.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const OPEN = 'cubic-bezier(.65, 0, .35, 1)';
const SHUT = 'cubic-bezier(.3, 0, .1, 1)'; // the far end comes in fast, then a soft landing on the strip
const RIDE = 'cubic-bezier(.55, 0, .25, 1)'; // from the button at the foot: what moves is right in front of you
const time = (px: number, ms: number) => Math.min(1.35, 0.7 + px / 7000) * ms;

const parts = [...document.querySelectorAll<HTMLDetailsElement>('[data-sheet]')];
const closing = new Set(parts.filter((p) => !p.open));
function save() {
  const names = [...closing].map((p) => p.dataset.sheet).join(',');
  try { localStorage.setItem('wip-closed', names); } catch {}
  document.dispatchEvent(new CustomEvent('wip:set', { detail: ['closed', names] })); // edit.ts saves it
}

for (const part of parts) {
  const sheet = part.parentElement!;
  const strip = part.querySelector('summary')!;
  const head = strip.firstElementChild!;
  const body = part.querySelector<HTMLElement>('.body')!;
  const next = sheet.nextElementSibling;
  let running: Animation[] = [];
  let opening = part.open; // where the motion is going
  let hold: Element | null = null; // what stays put on the screen while this sheet folds up above it

  const settle = () => {
    part.open = opening;
    part.classList.remove('is-closing', 'is-opening');
    running.forEach((a) => a.cancel());
    running = [];
  };
  const measure = () => {
    const s = sheet.getBoundingClientRect();
    return { height: s.height, head: head.getBoundingClientRect().top - s.top };
  };

  const start = () => {
    const y = scrollY;
    part.open = false;
    const shut = measure();
    part.open = true;
    const open = measure();
    if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });

    const pad = parseFloat(getComputedStyle(sheet).paddingTop);
    const timing: KeyframeAnimationOptions = {
      duration: time(open.height - shut.height, opening ? 900 : hold ? 950 : 700),
      easing: opening ? OPEN : hold ? RIDE : SHUT,
      fill: 'both',
    };
    const size = (height: number, top: number) => ({ height: `${height}px`, paddingTop: `${top}px`, paddingBottom: '0px', overflow: 'clip' });
    const ends = [size(shut.height, pad + shut.head - open.head), size(open.height, pad)];
    running = [sheet.animate(opening ? ends : ends.reverse(), timing)];
    if (!opening) running.push(body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Number(timing.duration) * 0.6, easing: 'ease-out', fill: 'both' }));
    running[0].onfinish = settle;

    if (hold) {
      const anchor = hold;
      const at = anchor.getBoundingClientRect().top;
      hold = null;
      const follow = () => {
        const dy = anchor.getBoundingClientRect().top - at;
        if (Math.abs(dy) >= 0.5) scrollBy({ top: dy, behavior: 'instant' });
        if (running.length) requestAnimationFrame(follow);
      };
      requestAnimationFrame(follow);
    }
  };

  strip.addEventListener('click', (event) => {
    event.preventDefault();
    opening = running.length ? !opening : !part.open;
    part.classList.toggle('is-closing', !opening);
    part.classList.toggle('is-opening', opening && !running.length);
    if (opening) closing.delete(part); else closing.add(part);
    save();
    if (still.matches) return settle();
    // Clicked again halfway: play it back from right there.
    if (running.length) running.forEach((a) => a.reverse());
    else start();
  });
  part.querySelector('.close')!.addEventListener('click', () => {
    if (!part.open || running.length) return;
    hold = still.matches ? null : next;
    strip.click();
    strip.focus({ preventScroll: true });
    if (still.matches) sheet.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}

// "Compact" folds Done, or Can start too, to its titles: the steps fade, the titles glide to their new places,
// and the sheet follows in its real height. Only animations, no classes or styles in the list: edit.ts compares it.
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.5, 0, .1, 1)';

/** Each group with a switch: its class, the class on html, and whether that class means folded. */
const folds = [
  { part: 'done', name: 'full', folded: false, setting: 'compact', running: [] as Animation[], turn: 0 },
  { part: 'can', name: 'slim', folded: true, setting: 'slim', running: [] as Animation[], turn: 0 },
];
const isFolded = (f: (typeof folds)[number]) => root.classList.contains(f.name) === f.folded;

/** Sets the switches in `el` (the page, or a fresh copy of the list) to how the page is. */
export function showCompact(el: ParentNode = document) {
  for (const f of folds) el.querySelector(`.${f.part} .compact`)?.setAttribute('aria-pressed', String(isFolded(f)));
}
showCompact();

document.addEventListener('click', async (event) => {
  const button = (event.target as Element).closest('.compact');
  const fold = button && folds.find((f) => button.closest(`.${f.part}`));
  if (!fold) return;
  const mine = ++fold.turn;
  const folded = button.getAttribute('aria-pressed') !== 'true'; // what it becomes
  button.setAttribute('aria-pressed', String(folded));
  const value = folded ? '1' : '0';
  try { localStorage.setItem(`wip-${fold.setting}`, value); } catch {}
  document.dispatchEvent(new CustomEvent('wip:set', { detail: [fold.setting, value] }));

  const part = button.closest<HTMLElement>(`.${fold.part}`)!; // it changes height, not the columns in it: they would break anew
  const items = [...part.querySelectorAll<HTMLElement>('.item')];
  const steps = [...part.querySelectorAll<HTMLElement>('ul')];
  const flip = () => root.classList.toggle(fold.name, folded === fold.folded);
  if (calm.matches) return void flip();

  if (folded) {
    const fades = steps.map((ul) => ul.animate({ opacity: 0 }, { duration: 140, easing: 'ease-in', fill: 'forwards' }));
    await Promise.allSettled(fades.map((a) => a.finished));
    fades.forEach((a) => a.cancel());
    if (mine !== fold.turn) return; // clicked again meanwhile
  }
  // Measured while an earlier fold may still be moving, so a second click goes on from right there.
  const place = () => items.map((item) => item.querySelector('h3')!.getBoundingClientRect());
  const before = place();
  const height = part.offsetHeight;
  fold.running.forEach((a) => a.cancel());
  flip();
  const after = place();
  const timing = { duration: 460, easing: EASE };
  fold.running = [
    part.animate({ height: [`${height}px`, `${part.offsetHeight}px`], overflow: ['clip', 'clip'] }, timing),
    ...items.map((item, i) => item.animate({ transform: [`translate(${before[i].left - after[i].left}px, ${before[i].top - after[i].top}px)`, 'none'] }, timing)),
    ...(folded ? [] : steps.map((ul) => ul.animate({ opacity: [0, 1] }, { duration: 300, delay: 220, easing: 'ease-out', fill: 'backwards' }))),
  ];
});

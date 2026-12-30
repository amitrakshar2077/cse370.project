// How the list moves: glide(), also used by edit.ts. And "Compact", which folds Done, or Can start too, to its titles: the steps fade, the titles glide to their new places,
// and the sheet follows in its real height. Only animations, no classes or styles in the list: edit.ts compares it.
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.5, 0, .1, 1)';

/** Each group with a switch: its class, the class on html, and whether that class means folded. */
const folds = [
  { part: 'done', name: 'full', folded: false, setting: 'compact', turn: 0 },
  { part: 'can', name: 'slim', folded: true, setting: 'slim', turn: 0 },
];
const isFolded = (f: (typeof folds)[number]) => root.classList.contains(f.name) === f.folded;

/** Sets the switches in `el` (the page, or a fresh copy of the list) to how the page is. */
export function showCompact(el: ParentNode = document) {
  for (const f of folds) el.querySelector(`.${f.part} .compact`)?.setAttribute('aria-pressed', String(isFolded(f)));
}
showCompact();

/** Does `change` to the list, and lets what stands somewhere else after it glide there; the sheet follows in its real height.
 *  The list may be a fresh copy afterwards: an item is known by its number. Called again halfway, it goes on from right there. */
let running: Animation[] = [];
export function glide(change: () => void) {
  if (calm.matches) return change();
  const look = () => {
    const parts = new Map([...document.querySelectorAll<HTMLElement>('#list > section')].map((part) => {
      // The part changes height, not the columns in it: they would break anew. Of Now it is the folder.
      const box = part.matches('.now') ? part.querySelector<HTMLElement>('.items')! : part;
      return [part.className, { part, box, height: box.offsetHeight }];
    }));
    const items = new Map([...document.querySelectorAll<HTMLElement>('#list .item')].map((item) => {
      const [at, from] = [item.querySelector('h3')!, item.closest('section')!].map((el) => el.getBoundingClientRect());
      return [item.dataset.item, { item, x: at.left - from.left, y: at.top - from.top }];
    }));
    return { parts, items };
  };
  const before = look();
  running.forEach((a) => a.cancel());
  change();
  const after = look();
  const timing = { duration: 460, easing: EASE };
  running = [];
  for (const [name, { box, height }] of after.parts) {
    const was = before.parts.get(name)?.height ?? height;
    if (Math.abs(was - height) >= 1) running.push(box.animate({ height: [`${was}px`, `${height}px`], overflow: ['clip', 'clip'] }, timing));
  }
  for (const [no, { item, x, y }] of after.items) {
    const was = before.items.get(no);
    if (was && Math.hypot(was.x - x, was.y - y) >= 0.5) running.push(item.animate({ transform: [`translate(${was.x - x}px, ${was.y - y}px)`, 'none'] }, timing));
  }
}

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

  const steps = [...button.closest('section')!.querySelectorAll<HTMLElement>('ul')];
  const flip = () => root.classList.toggle(fold.name, folded === fold.folded);
  if (calm.matches) return void flip();

  if (folded) {
    const fades = steps.map((ul) => ul.animate({ opacity: 0 }, { duration: 140, easing: 'ease-in', fill: 'forwards' }));
    await Promise.allSettled(fades.map((a) => a.finished));
    fades.forEach((a) => a.cancel());
    if (mine !== fold.turn) return; // clicked again meanwhile
  }
  glide(flip);
  if (!folded) for (const ul of steps) ul.animate({ opacity: [0, 1] }, { duration: 300, delay: 220, easing: 'ease-out', fill: 'backwards' });
});

// The actions in the notes (notes/Action.astro) fold one by one, or all at once.
// While one folds, its labels travel from the steps to their place in the short view, and back when it opens.
const folds = [...document.querySelectorAll<HTMLElement>('[data-fold]')];
const all = document.querySelector<HTMLElement>('[data-fold-all]');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const isOpen = (button: Element) => button.getAttribute('aria-expanded') === 'true';

const TIME = 440;
const EASE = 'cubic-bezier(0.3, 0, 0.1, 1)';
const running = new Map<HTMLElement, Animation[]>();

/** The middle of an element, seen from the corner of its action. */
function middle(el: Element, box: DOMRect) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
}

function slide(button: HTMLElement, open: boolean) {
  const view = button.closest('p')!.parentElement!.querySelector<HTMLElement>(':scope > .view')!;
  const short = view.querySelector<HTMLElement>('.short')!;
  const steps = view.querySelector<HTMLElement>('.steps')!;
  const labels = [...short.querySelectorAll<HTMLElement>('.term, code')];
  const before = running.get(view);

  // Pressed again halfway: go on from where things are now.
  const height = view.offsetHeight;
  const now = before && labels.map((label) => middle(label, view.getBoundingClientRect()));
  before?.forEach((a) => a.cancel());
  button.setAttribute('aria-expanded', String(open));
  if (calm.matches) return;
  view.classList.add('folding');

  // Each label's twin is the first one in the steps with the same word.
  const box = view.getBoundingClientRect();
  const word = (el: Element) => el.textContent!.trim().toLowerCase();
  const terms = [...steps.querySelectorAll<HTMLElement>('.term')];
  const tables = [...steps.querySelectorAll<HTMLElement>('.touches code')];
  const size = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
  const trips = labels.map((label, i) => {
    const twin = label.matches('code')
      ? tables.find((t) => word(t) === word(label))
      : terms.find((t) => word(t).replace(/s$/, '') === word(label));
    const home = middle(label, box);
    const away = twin ? middle(twin, box) : home;
    const scale = twin ? size(twin) / size(label) : 1;
    const from = now?.[i] ?? (open ? home : away);
    const to = open ? away : home;
    const at = (p: typeof home, s: number) => `translate(${p.x - home.x}px, ${p.y - home.y}px) scale(${s})`;
    return { label, twin, frames: [at(from, open ? 1 : scale), at(to, open ? scale : 1)] };
  });
  const end = (open ? steps : short).offsetHeight;

  const list: Animation[] = [];
  const move = (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions = {}) =>
    list.push(el.animate(frames, { duration: TIME, easing: EASE, fill: 'both', ...options }));
  move(view, [{ height: `${height}px` }, { height: `${end}px` }]);
  for (const { label, twin, frames } of trips) {
    move(label, frames.map((transform) => ({ transform })));
    if (twin) move(twin, [{ opacity: 0 }, { opacity: 0 }]);
  }
  [...steps.children].forEach((step, i) => {
    if (open) move(step as HTMLElement, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: Math.min(60 + i * 55, TIME - 240) });
    else move(step as HTMLElement, [{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'ease-out' });
  });

  running.set(view, list);
  Promise.all(list.map((a) => a.finished)).then(() => {
    view.classList.remove('folding');
    list.forEach((a) => a.cancel());
    running.delete(view);
  }, () => {}); // pressed again: the next one takes over
}

function label() {
  if (!all) return;
  const collapse = folds.some(isOpen);
  all.dataset.foldAll = collapse ? 'collapse' : 'expand';
  all.querySelector('span')!.textContent = collapse ? 'Collapse all' : 'Expand all';
}

function fold(which: HTMLElement[], open: boolean) {
  for (const button of which) if (isOpen(button) !== open) slide(button, open);
  label();
  const names = folds.filter((b) => !isOpen(b)).map((b) => b.dataset.fold).join(',');
  try { localStorage.setItem('wip-folded', names); } catch {}
  document.dispatchEvent(new CustomEvent('wip:set', { detail: ['folded', names] })); // edit.ts saves it
}

label();
for (const button of folds) button.addEventListener('click', () => fold([button], !isOpen(button)));
all?.addEventListener('click', () => fold(folds, !folds.some(isOpen)));

// Changing the list on the page. Each change is posted in the background, then the list is fetched again and swapped in
// only if something moved or changed: the page itself never reloads. Loaded on this computer only (see canEdit in todo.ts).
import { glide, showCompact } from './done';
const root = document.documentElement;
const list = () => document.getElementById('list')!;
const toast = document.getElementById('toast')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- Saving
let changes = 0; // counts every change, so an answer from before the latest one is thrown away
let posting = 0;
let queue: Promise<unknown> = Promise.resolve();
const held = new Map<HTMLButtonElement, number>(); // ticks that are shown but not sent yet

function post(fields: Record<string, string>, keepalive = false) {
  changes++;
  posting++;
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  const send = async () => {
    let refused = '';
    try {
      const answer = await fetch('/wip', { method: 'POST', body, headers: { 'x-wip': '1' }, keepalive });
      if (!answer.ok) refused = answer.status === 409 ? await answer.text() : 'Not saved.';
    } catch { refused = 'Not saved. Is the dev server running?'; }
    posting--;
    if (refused) say(refused);
    return !refused;
  };
  const sent = keepalive ? send() : queue.then(send);
  queue = sent;
  return sent;
}

// ---- Showing the list as it is in the file
let timer = 0;
let due = 0; // when the refresh that is planned will run
function refresh(wait = 0) {
  due = Math.max(due, Date.now() + wait);
  clearTimeout(timer);
  timer = window.setTimeout(load, Math.max(0, due - Date.now()));
}

const typing = () => {
  const at = document.activeElement;
  return at instanceof HTMLInputElement && list().contains(at) && at.type !== 'date' && (at.matches('.rename') || at.value !== '');
};

async function load() {
  if (posting || held.size || typing()) return refresh(150);
  const mine = changes;
  let text: string;
  try {
    const answer = await fetch('/wip');
    if (!answer.ok) return;
    text = await answer.text();
  } catch { return; }
  if (mine !== changes || typing()) return refresh(150);

  const page = new DOMParser().parseFromString(text, 'text/html');
  const fresh = page.getElementById('list');
  if (!fresh) return;
  document.getElementById('count')!.textContent = page.getElementById('count')!.textContent;
  prepare(fresh);
  if (bare(fresh).isEqualNode(bare(list()))) return;

  const order = (el: Element) => [...el.querySelectorAll('h2, .item')].map((x) => x.getAttribute('style')).join();
  const moved = order(fresh) !== order(list());
  const swap = () => {
    const at = document.activeElement;
    const [row, name, value] = at && list().contains(at)
      ? [at.closest<HTMLElement>('.item')?.dataset.item, at.getAttribute('name'), at.getAttribute('value')] : [];
    const ring = at?.matches('input, :focus-visible');
    list().replaceWith(document.adoptNode(fresh));
    if (!row || !ring) return;
    const same = [...document.querySelectorAll<HTMLElement>(`.item[data-item="${row}"] [name="${name}"]`)];
    (same.find((x) => name === 'due' || x.getAttribute('value') === value) ?? same[0])?.focus({ preventScroll: true });
  };
  if (!moved) {
    const tags = () => [...list().querySelectorAll<HTMLElement>('.tag:not(.blank)[value]')];
    const key = (tag: Element) => `${itemOf(tag)} ${tag.getAttribute('value')}`;
    const old = new Set(tags().map(key));
    glide(swap);
    if (!calm.matches) for (const tag of tags()) if (!old.has(key(tag))) tag.animate({ opacity: [0, 1], scale: ['.5', '1'] }, { duration: 300, easing: 'cubic-bezier(.3, 1.8, .5, 1)' });
    return;
  }
  if (!document.startViewTransition || calm.matches) return swap();
  // The items slide to their new places. They only have names meanwhile, or the light / dark switch would lift them out of its circle.
  root.classList.add('moving');
  document.startViewTransition(swap).finished.finally(() => root.classList.remove('moving'));
}

// Astro's dev toolbar takes its own notes (data-astro-source-...) off the page a moment after loading. They are no change:
// without this the list was swapped after every click, which cut its animations short.
function bare(el: Element) {
  const copy = el.cloneNode(true) as Element;
  for (const x of [copy, ...copy.querySelectorAll('*')]) for (const name of ['data-astro-source-file', 'data-astro-source-loc']) x.removeAttribute(name);
  return copy;
}

// A new copy of the list starts in the same state as the one it replaces.
function prepare(el: Element) {
  const tagging = root.classList.contains('tagging');
  el.querySelectorAll<HTMLButtonElement>('.tags button').forEach((b) => { b.toggleAttribute('disabled', !tagging); });
  showCompact(el);
  el.querySelector('#tagging')?.setAttribute('aria-pressed', String(tagging));
}
// The file changed, also by hand or in another tab.
if (import.meta.hot) import.meta.hot.on('wip:list', () => refresh(100));

// ---- Ticks and the other buttons
const itemOf = (el: Element) => el.closest<HTMLElement>('.item')!.dataset.item!;
const plain = (text: string) => text.replace(/ *\[EER\]$/i, ''); // [EER] shows as a mark, not as words
const isDone = (step: Element) => step.getAttribute('aria-checked') === 'true';

// The line under a title and its "3 of 9" move at once, not only when the fresh list is in.
function meter(item: Element) {
  const all = [...item.querySelectorAll('button.step')];
  const done = all.filter(isDone).length;
  const count = item.querySelector('.count');
  if (count) count.textContent = `${done} of ${all.length}`;
  item.querySelectorAll('.meter i').forEach((piece, n) => { piece.className = n < done ? 'on' : 'off'; });
}

function sendTick(step: HTMLButtonElement, keepalive = false) {
  clearTimeout(held.get(step));
  held.delete(step);
  post({ item: itemOf(step), toggle: step.value, to: isDone(step) ? '1' : '0' }, keepalive)
    .then((ok) => refresh(ok ? 600 : 0)); // finished items leave a moment later, not under the mouse
}

document.addEventListener('submit', (event) => {
  const form = event.target as HTMLFormElement;
  if (!list().contains(form)) return;
  event.preventDefault();
  const button = event.submitter as HTMLButtonElement | null;
  if (button?.matches('.step')) {
    // Shown at once and sent a little later: the second click of a double click turns it back.
    button.setAttribute('aria-checked', String(!isDone(button)));
    meter(button.closest('.item')!);
    if (isDone(button) && !calm.matches) button.animate(
      { boxShadow: ['0 0 0 0 var(--tick)', '0 0 0 8px transparent'], transform: ['scale(.82)', 'scale(1.12)', 'scale(1)'] },
      { duration: 420, easing: 'ease-out', pseudoElement: '::before' },
    );
    changes++;
    clearTimeout(held.get(button));
    held.set(button, window.setTimeout(() => sendTick(button), 300));
    return;
  }
  const item = String(new FormData(form).get('item'));
  const menu = button?.closest<HTMLElement>('#pick'); // "Now": the floating list of what to work on
  menu?.hidePopover();
  if (menu && button!.hasAttribute('aria-current')) return;
  if (button) post({ item, [button.name]: button.value }).then(() => refresh());
  for (const input of button ? [] : form.elements) {
    if (!(input instanceof HTMLInputElement) || input.type === 'hidden') continue;
    const value = input.value.trim();
    if (input.type === 'date') { post({ item, due: value }).then(() => refresh()); continue; }
    if (!value) continue; // Enter sends, and then leaving the field would send again
    input.value = '';
    post({ item, [input.name]: value }).then((ok) => {
      if (!ok && !input.value) input.value = value;
      refresh();
    });
  }
});
addEventListener('pagehide', () => { for (const step of [...held.keys()]) sendTick(step, true); });

// A name, a new step or a date saves when you leave the field, pick one or press Enter.
document.addEventListener('change', (event) => {
  const input = event.target as HTMLInputElement;
  if (!input.matches('.add input, .blank input, .due input')) return;
  // Typing a date passes through years like 0002, and through half a date.
  if (input.type === 'date' && (input.validity.badInput || !input.validity.valid)) return;
  input.form?.requestSubmit();
});
document.addEventListener('click', (event) => {
  const date = (event.target as Element).closest<HTMLInputElement>('.due input');
  if (date) try { date.showPicker(); } catch {}
});

// ---- Changing the words of a step: right-click it, double-click the words, or F2
function edit(step: HTMLButtonElement) {
  if (held.has(step)) sendTick(step); // the two clicks cancelled out; sent now, while the step still has its old words
  const item = itemOf(step);
  const old = step.value;
  const input = document.createElement('input');
  input.className = 'rename';
  input.value = old;
  input.maxLength = 80;
  input.setAttribute('aria-label', `New words for ${plain(old)}. Empty deletes it.`);
  step.hidden = true;
  step.after(input);
  input.select();
  let open = true;
  const close = (save: boolean, enter = false) => {
    if (!open) return;
    open = false;
    const words = input.value.replace(/\s+/g, ' ').trim();
    const index = [...step.closest('ul')!.querySelectorAll('.step')].indexOf(step);
    const done = isDone(step) ? '1' : '0';
    step.hidden = false;
    if (enter) step.focus({ preventScroll: true });
    input.remove();
    if (!save || words === old) return;
    if (!words) {
      if (!enter) return; // leaving an empty field changes nothing, only Enter deletes
      post({ item, remove: old }).then((ok) => {
        if (ok) say(`Deleted “${plain(old)}”`, () => post({ item, add: old, at: String(index), done }).then(() => refresh()));
        refresh();
      });
      return;
    }
    const show = (text: string) => { step.value = text; step.querySelector('.words')!.textContent = plain(text); };
    show(words);
    post({ item, rename: old, text: words }).then((ok) => { if (!ok) show(old); refresh(); });
  };
  input.addEventListener('blur', () => close(true));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); close(true, true); }
    if (event.key === 'Escape') { event.stopPropagation(); close(false, true); }
  });
}
document.addEventListener('dblclick', (event) => {
  const words = (event.target as Element).closest('button.step .words');
  if (words) edit(words.closest<HTMLButtonElement>('button.step')!);
});

// Shift + right-click still gives the browser's own menu.
document.addEventListener('contextmenu', (event) => {
  const step = (event.target as Element).closest<HTMLButtonElement>('button.step');
  if (!step || event.shiftKey) return;
  event.preventDefault();
  edit(step);
});

// ---- A line at the bottom: what was refused, or a way back
let hide = 0;
function say(text: string, undo?: () => void) {
  toast.replaceChildren(text);
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Undo';
    button.addEventListener('click', () => { toast.classList.remove('on'); undo(); });
    toast.append(button);
  }
  toast.classList.add('on');
  clearTimeout(hide);
  hide = window.setTimeout(() => toast.classList.remove('on'), 8000);
}

// ---- Tag mode: every item gets a blank tag to write a name on, and a click takes a tag off
let tagging = root.classList.contains('tagging');
const blanks = () => [...document.querySelectorAll<HTMLElement>('.blank')];
async function turn(on: boolean) {
  tagging = on;
  try { if (on) sessionStorage.setItem('wip-tagging', '1'); else sessionStorage.removeItem('wip-tagging'); } catch {}
  document.getElementById('tagging')?.setAttribute('aria-pressed', String(on));
  const off = { opacity: 0, transform: 'scale(.5) rotate(-14deg)' };
  if (!on && !calm.matches) {
    const leaving = blanks().map((tag) => tag.animate(off, { duration: 150, easing: 'ease-in', fill: 'forwards' }));
    await Promise.allSettled(leaving.map((a) => a.finished));
    leaving.forEach((a) => a.cancel());
    if (tagging) return; // pressed again meanwhile
  }
  const was = root.classList.contains('tagging');
  glide(() => { root.classList.toggle('tagging', on); prepare(list()); });
  // The blank tags come swinging in from their holes, one after the other.
  if (on && !was && !calm.matches) blanks().forEach((tag, i) => tag.animate([off, { opacity: 1, transform: 'scale(1) rotate(4deg)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 60 + i * 16, easing: 'ease-out', fill: 'backwards' }));
}
prepare(list());
document.addEventListener('click', (event) => {
  if (!(event.target as Element).closest('#tagging')) return;
  turn(!tagging);
  if (tagging) document.querySelector<HTMLInputElement>('.done .blank input')?.focus({ preventScroll: true });
});
document.addEventListener('keydown', (event) => {
  const at = event.target as HTMLElement;
  if (event.key === 'Escape') {
    if (at.matches('.add input')) (at as HTMLInputElement).value = '';
    if (tagging) turn(false);
  }
  // By itself Enter would press the form's first button, which takes a tag off.
  if (event.key === 'Enter' && at.matches('.blank input')) { event.preventDefault(); (at as HTMLInputElement).form?.requestSubmit(); }
  if (event.key === 'F2' && at.matches('button.step')) edit(at as HTMLButtonElement);
});

// ---- Dark mode, paper, Compact, folded actions and closed sheets go into settings.json
document.addEventListener('wip:set', (event) => {
  const [set, value] = (event as CustomEvent<[string, string]>).detail;
  post({ set, value });
});

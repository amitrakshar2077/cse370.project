// Pointing at things in Eer.astro and Schema.astro.
for (const svg of document.querySelectorAll<SVGSVGElement>('.eer')) {
  const nodes = [...svg.querySelectorAll<SVGGElement>('[data-node]')];
  let now: Element | null = null;
  const trace = (node: SVGGElement | null) => {
    if (node === now) return;
    now = node;
    svg.classList.toggle('e-tracing', !!node);
    const near = node?.dataset.near!.split(' ');
    for (const n of nodes) n.classList.toggle('e-lit', !!near?.includes(n.dataset.node!));
  };
  // At once, for these are small: the card you are on, the attribute under the pointer, and the parts of a composite one.
  const tip = svg.querySelector<SVGGElement>('.e-tip')!;
  const [slip, words] = [tip.querySelector('rect')!, tip.querySelector('text')!];
  let here: Element | null = null;
  let row: SVGGElement | null = null;
  const point = (node: SVGGElement | null, to: SVGGElement | null) => {
    if (node !== here) {
      here?.classList.remove('e-here');
      node?.classList.add('e-here');
      here = node;
    }
    if (to === row) return;
    row = to;
    for (const r of svg.querySelectorAll('.e-on')) r.classList.remove('e-on');
    tip.classList.toggle('e-shown', !!to?.dataset.tip);
    if (!to || !node) return;
    to.classList.add('e-on');
    // In a schema: its line, and the column at the other end.
    for (const id of to.dataset.lights?.split(' ') ?? []) svg.querySelector(`[data-node="${id}"], [data-cell="${id}"]`)?.classList.add('e-on');
    for (const r of node.querySelectorAll<SVGGElement>('[data-of]')) if (r.dataset.of === to.dataset.name) r.classList.add('e-on');
    place();
  };
  // The words go beside the card, so they cover no other attribute.
  const place = () => {
    const node = here as SVGGElement | null;
    if (!node || !row?.dataset.tip) return;
    words.textContent = row.dataset.tip;
    const wide = words.getComputedTextLength() + 24;
    slip.setAttribute('width', String(wide));
    tip.style.setProperty('--pen', row.style.getPropertyValue('--pen') || node.style.getPropertyValue('--pen'));
    // In a schema they go under the column.
    if (row.dataset.cell) {
      const cell = row.querySelector<SVGPathElement>('.e-glow')!.getBBox();
      const most = svg.viewBox.baseVal.width - wide - 8;
      tip.setAttribute('transform', `translate(${Math.min(most, Math.max(8, cell.x + cell.width / 2 - wide / 2))} ${cell.y + cell.height + 9})`);
      return;
    }
    const card = node.querySelector<SVGRectElement>('.e-card')!.getBBox();
    const line = row.querySelector<SVGRectElement>('.e-glow')!.getBBox();
    let left = line.width < card.width / 2 && line.x < card.x + card.width / 2; // the first of two columns
    // On the other side when only that one has room in the window.
    const edge = node.querySelector('.e-card')!.getBoundingClientRect();
    const view = (svg.closest('.view') ?? document.documentElement).getBoundingClientRect();
    const need = ((wide + 14) * edge.width) / card.width;
    const fits = { left: edge.left - need > view.left, right: edge.right + need < view.right };
    if (fits.left !== fits.right) left = fits.left;
    tip.setAttribute('transform', `translate(${left ? card.x - wide - 14 : card.x + card.width + 14} ${line.y + line.height / 2 - 15})`);
  };

  new ResizeObserver(place).observe(svg); // zoomed: there may be room on the other side now

  // Only once the pointer rests: dimming draws the whole diagram anew, too much to do for all it passes over.
  let wait = 0;
  const soon = (node: SVGGElement | null) => {
    clearTimeout(wait);
    wait = window.setTimeout(() => {
      // Not while it is dragged or zoomed in a Viewport.astro.
      if (svg.closest('.held, .moving')) soon(node);
      else trace(node);
    }, 90);
  };
  svg.addEventListener('pointerover', (event) => {
    const target = event.target as Element;
    if (!svg.closest('.held, .moving')) point(target.closest('.e-line, .e-gap') ? null : target.closest<SVGGElement>('[data-node]'), target.closest<SVGGElement>('.e-row'));
    // A line is too thin to mean it.
    soon(target.closest('.e-line, .e-gap') ? null : target.closest<SVGGElement>('[data-node]'));
  });
  svg.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') { point(null, null); soon(null); } });
}
export {};

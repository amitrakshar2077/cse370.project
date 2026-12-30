// Runs in the browser, for PartTable and PartTray.
// Add without leaving the list: the row says how many are in the cart, and a part that is new to the cart raises the header count.
document.querySelectorAll<HTMLFormElement>('form[data-add]').forEach((form) => {
  const button = form.querySelector('button')!;
  const note = form.querySelector('.note')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const body = new URLSearchParams(new FormData(form) as unknown as Record<string, string>);
    button.disabled = true;
    let error = 'Could not add it. Try again.';
    try {
      const res = await fetch(form.action, { method: 'POST', headers: { accept: 'application/json' }, body });
      const data = await res.json();
      if (data.login) return location.assign(data.login);
      if (res.ok) {
        error = '';
        note.textContent = `${data.inCart} in cart`;
        const count = document.querySelector('#cart-count');
        if (count && data.inCart === Number(body.get('quantity') ?? 1)) count.textContent = String(Number(count.textContent) + 1);
      } else error = data.error ?? error;
    } catch { /* offline, or not JSON: the message above */ }
    finally { button.disabled = false; }
    note.classList.toggle('bad', error !== '');
    if (error) note.textContent = error;
    button.focus();
  });
});

export {};








/*
 * ┌───────────────────────────────────────────────────────┐
 * │  ADD TO CART: and stay on the page  (browser)         │
 * └───────────────────────────────────────────────────────┘
 *
 * For the lists of parts, PartTable.astro and PartTray.astro. Every row there has a small form with an Add button.
 *
 * 1. You press Add. on_submit() stops the browser from opening another page.
 * 2. It sends the form to src/pages/cart/add.ts, and gets JSON back.
 * 3. The row says how many are in the cart now. If the part is new in there, the number in the header goes up.
 *
 * Without scripts the form still works, then the browser goes to that page and comes back.
 */


// ══════════════════════════════════════════════
// MARK: - Types

/* What cart/add.ts answers. */
type CART_TAnswer = {
    login?:  string;                                        // you have to log in first, this is where
    inCart?: number;                                        // how many of this part are in the cart now
    error?:  string;
};




// ══════════════════════════════════════════════
// MARK: - Functions

/* Everything in the cart came from this press ==> it wasn't in there before, so the header counts one more. */
function header_count_update(in_cart: undefined | number, added: number): void
{
    const count: null | Element = document.querySelector('#cart-count');

    if (count !== null && in_cart === added) {
        count.textContent = String(Number(count.textContent) + 1);
    }
}

async function on_submit(event: SubmitEvent): Promise<void>
{
    event.preventDefault();

    const form:   HTMLFormElement   = event.currentTarget as HTMLFormElement;               // read it before the first await, after that it's null
    const button: HTMLButtonElement = form.querySelector('button')!;
    const note:   HTMLElement       = form.querySelector<HTMLElement>('.note')!;

    if (button.disabled) return;                            // the one before is still on its way

    const body: URLSearchParams = new URLSearchParams(new FormData(form) as unknown as Record<string, string>);
    let  error: string          = 'Could not add it. Try again.';

    button.disabled = true;

    try {
        const response: Response     = await fetch(form.action, { method: 'POST', headers: { accept: 'application/json' }, body: body });
        const answer:   CART_TAnswer = await response.json();

        if (answer.login) {
            location.assign(answer.login);
            return;
        }
        if (response.ok) {
            error            = '';
            note.textContent = `${answer.inCart} in cart`;
            header_count_update(answer.inCart, Number(body.get('quantity') ?? 1));
        }
        else {
            error = answer.error ?? error;
        }
    }
    catch {                                                 // offline, or the answer isn't JSON. Then the error from above stays
    }
    finally {
        button.disabled = false;
    }

    note.classList.toggle('bad', error !== '');
    if (error !== '') {
        note.textContent = error;
    }
    button.focus();
}




// ══════════════════════════════════════════════
// MARK: - Start

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-add]')) {
    form.addEventListener('submit', on_submit);
}

export {};                                                  // makes this file a module, so its names don't get mixed up with those of other scripts

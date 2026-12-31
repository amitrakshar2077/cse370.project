






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SEND ONCE: no double messages  (browser)             │
 * └───────────────────────────────────────────────────────┘
 *
 * An upload takes a moment, and people press Send again. That would send the message twice.
 * So after the first press, the forms on the page ignore every other one.
 */


function is_sending_set(is_sending: boolean): void
{
    for (const form of document.querySelectorAll<HTMLFormElement>('main form')) {
        form.toggleAttribute('data-sending', is_sending);
        for (const button of form.querySelectorAll<HTMLButtonElement>('button[type="submit"]')) {
            button.setAttribute('aria-disabled', String(is_sending));       // not "disabled", or the browser forgets which button you pressed
        }
    }
}

function on_submit(event: SubmitEvent): void
{
    const form: HTMLFormElement = event.currentTarget as HTMLFormElement;

    if (form.hasAttribute('data-sending')) event.preventDefault();
    else                                   is_sending_set(true);
}

function on_page_show(): void
{
    is_sending_set(false);                                  // you came back with the back button, now you can send again
}

export function send_once(): void
{
    for (const form of document.querySelectorAll<HTMLFormElement>('main form[method="post"]')) {
        form.addEventListener('submit', on_submit);
    }
    window.addEventListener('pageshow', on_page_show);
}

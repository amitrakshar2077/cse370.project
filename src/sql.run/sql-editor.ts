






import { sqlToHtml, type SqlClasses }  from './sql-highlight';
import { sql_is_clear, sql_is_complete }  from './sql-split';






/*
 * ┌───────────────────────────────────────────────────┐
 * │  SQL EDITOR: the code box on /mysql  (browser)    │
 * └───────────────────────────────────────────────────┘
 *
 * A <textarea> can only have one text colour. So there are two layers on top of each other:
 *
 *      #sql        the real <textarea>. You type here, but its letters are transparent. You only see the cursor.
 *      #colours    a <pre> right below it, with the same text in colours.
 *
 * Every time you type, colours_update() copies the text from the first one to the second one.
 * Both need the same font, size and line height, or the cursor stands next to the wrong letter.
 *
 * There are three places that the server fills. After every run we swap in what is new:
 *
 *      #runs       the past runs and their results, in the #history box that scrolls. The newest run is at the bottom.
 *      #decide     ROLLBACK and COMMIT, next to the Run button. They only work while a transaction is open.
 *      #status     one message below the editor.
 *
 * Under the past runs there is a prompt, so you can type in the history too, like in the terminal. It has the same two layers:
 * #line is the <textarea>, #line-colours is the <pre>, and #marks is the "MariaDB [electro2077]> " in front of them.
 */


// ══════════════════════════════════════════════
// MARK: - Settings

export const SQL_COLOURS: SqlClasses = { keyword: 'k', function: 'f', string: 's', number: 'n', comment: 'c', param: 'p', quoted: 'q' };

const TAB: string = '    ';

const VIEW_SAVED:   string = 'mysql-view';                  // the names in localStorage
const FONT_SAVED:   string = 'mysql-history-font';
const HEIGHT_SAVED: string = 'mysql-history-height';
const FOLD_SAVED:   string = 'mysql-fold-';                 // + "cheatsheet" or "samples"

export const FONT_NORMAL: number = 17;                      // the text in the history, in px. The editor has 17 too
export const FONT_MIN:    number = 12;                      // the two ends of the slider
export const FONT_MAX:    number = 32;
const HEIGHT_MIN:  number = 120;                           // px. There is no maximum, the page just gets longer
const HEIGHT_STEP: number = 40;                             // one press of the up or down arrow key




// ══════════════════════════════════════════════
// MARK: - Editor

export function colours_html(sql: string): string
{
    return sqlToHtml(sql, SQL_COLOURS, true) + '\n';        // a <pre> hides its last empty line, one more "\n" keeps it
}

export function line_numbers(sql: string): string
{
    let text: string = '';

    for (let line: number = 1; line <= sql.split('\n').length; line++) {
        text += line + '\n';
    }
    return text;
}

export function prompt_text(database: string): string
{
    return `MariaDB [${database}]> `;
}

/* A statement with more lines gets "->" under the prompt. */
export function arrow_text(prompt: string): string
{
    return '->'.padStart(prompt.length - 1) + ' ';
}

/* localStorage can be blocked in a browser. Then we just don't remember anything. */
function saved_read(name: string): null | string
{
    try { return localStorage.getItem(name); } catch { return null; }
}

function saved_write(name: string, value: string): void
{
    try { localStorage.setItem(name, value); } catch { /* blocked */ }
}

/* The statements you typed yourself, not the START TRANSACTION that the page added. */
function commands_read(runs: HTMLElement): string[]
{
    const commands: string[] = [];

    for (const element of runs.querySelectorAll<HTMLElement>('[data-ran]')) {
        commands.push(element.dataset.ran!);
    }
    return commands;
}

class SQL_Editor
{
    private readonly form:    HTMLFormElement;
    private readonly box:     HTMLTextAreaElement;
    private readonly colours: HTMLElement;
    private readonly numbers: HTMLElement;
    private readonly run:     HTMLButtonElement;
    private readonly history: HTMLElement;
    private readonly runs:    HTMLElement;                  // the past runs, inside of the history
    private readonly line:    HTMLTextAreaElement;          // the prompt, at the end of the history
    private readonly line_colours: HTMLElement;
    private readonly marks:   HTMLElement;
    private readonly status:  HTMLElement;
    private          decide:  HTMLElement;                  // not readonly, every run swaps in a new one
    private readonly ask:     HTMLDialogElement;            // "ROLLBACK or COMMIT?", when you clear while a transaction is open
    private readonly grip:    HTMLElement;                // the bar at the bottom of the history, drag it to resize
    private          steps_back: number = 0;                // arrow up in the prompt: 1 ==> the last command, 2 ==> the one before...
    private readonly old_commands: string[] = [];           // from runs that are not in the history anymore. Arrow up still finds them
    private          line_draft: string = '';               // what you were typing before you pressed arrow up
    private readonly font:    HTMLInputElement;             // the slider for the text size
    private          drag_from: number = 0;                 // height of the history minus the mouse position, when the drag started
    private          tab_leaves: boolean = false;           // after Escape, Tab goes to the next button again
    private          idle_timer: undefined | number = undefined;

    public constructor(form: HTMLFormElement)
    {
        this.form    = form;
        this.box     = form.querySelector<HTMLTextAreaElement>('#sql')!;
        this.colours = form.querySelector<HTMLElement>('#colours')!;
        this.numbers = form.querySelector<HTMLElement>('#numbers')!;
        this.run     = form.querySelector<HTMLButtonElement>('#run')!;
        this.history = form.querySelector<HTMLElement>('#history')!;
        this.runs    = form.querySelector<HTMLElement>('#runs')!;
        this.line    = form.querySelector<HTMLTextAreaElement>('#line')!;
        this.line_colours = form.querySelector<HTMLElement>('#line-colours')!;
        this.marks   = form.querySelector<HTMLElement>('#marks')!;
        this.status  = document.querySelector<HTMLElement>('#status')!;
        this.decide  = form.querySelector<HTMLElement>('#decide')!;
        this.ask     = form.querySelector<HTMLDialogElement>('#ask')!;
        this.grip    = form.querySelector<HTMLElement>('#grip')!;
        this.font    = form.querySelector<HTMLInputElement>('#font')!;

        this.box.addEventListener('input',    this.on_input.bind(this));
        this.box.addEventListener('keydown',  this.on_key.bind(this));
        this.line.addEventListener('input',   this.on_line_input.bind(this));
        this.line.addEventListener('keydown', this.on_line_key.bind(this));
        this.history.addEventListener('click', this.on_history_click.bind(this));
        this.font.addEventListener('input',   this.on_font.bind(this));
        form.addEventListener('keydown',      this.on_form_key.bind(this));
        form.querySelector<HTMLElement>('#clear')!.addEventListener('click', this.on_clear.bind(this));
        this.ask.addEventListener('click',    this.on_ask.bind(this));
        form.addEventListener('click',        this.on_click.bind(this));
        form.addEventListener('change',       this.on_change.bind(this));
        form.addEventListener('submit',       this.on_submit.bind(this));
        this.grip.addEventListener('pointerdown', this.on_drag_start.bind(this));
        this.grip.addEventListener('pointermove', this.on_drag.bind(this));
        this.grip.addEventListener('keydown',     this.on_grip_key.bind(this));
        this.grip.addEventListener('dblclick',    this.height_reset.bind(this));

        form.classList.add('live');                         // from now on, the letters of the <textarea> are transparent
        this.view_load();
        this.folds_load();
        this.size_load();
        this.line_update();
        this.newest_show();
        this.colours_update();
        this.transaction_update();
    }

    private colours_update(): void
    {
        this.colours.innerHTML   = colours_html(this.box.value);        // sqlToHtml() escapes the text, so "<b>" stays a text
        this.numbers.textContent = line_numbers(this.box.value);
    }

    /* The hints in the editor and the Run button follow the switch, and the open transaction if there is one. */
    private mode_update(): void
    {
        const is_on: boolean = new FormData(this.form).get('transaction') === '1';

        if      (this.is_open()) this.form.dataset.mode = 'open';
        else if (is_on)          this.form.dataset.mode = 'on';
        else                     this.form.dataset.mode = 'off';

        this.run.textContent = this.form.dataset.mode === 'off' ? 'Run and save' : 'Run';
    }

    /* Is a transaction open? Then the server wrote into #decide when it is undone by itself. */
    private is_open(): boolean
    {
        return this.decide.dataset.until !== undefined;
    }

    private transaction_update(): void
    {
        this.mode_update();
        window.clearTimeout(this.idle_timer);
        if (this.is_open()) {
            const wait: number = Number(this.decide.dataset.until) - Date.now() + 1000;     // one second later than the server, so it is really undone
            this.idle_timer = window.setTimeout(this.on_idle.bind(this), Math.max(wait, 1000));
        }
    }

    /* Ask the server how it ended. If another tab ran something in between, the transaction is still open, and just gets a new time. */
    private async on_idle(): Promise<void>
    {
        if (this.run.disabled) {                            // a run is on its way, its answer brings the news
            return;
        }
        await this.page_swap(undefined);
        if (this.is_open() === false && this.status.querySelector('.flash') === null) {
            this.message_show('Nothing was run for a while, so the transaction was undone. Nothing was saved.');
        }
    }

    private message_show(text: string): void
    {
        const message: HTMLParagraphElement = document.createElement('p');
        message.className   = 'flash';
        message.textContent = text;
        this.status.replaceChildren(message);
    }

    private buttons_disable(is_disabled: boolean): void
    {
        this.run.disabled  = is_disabled;
        this.line.readOnly = is_disabled;                   // "disabled" would also take the cursor out of it
        for (const button of this.decide.querySelectorAll<HTMLButtonElement>('button')) {
            button.disabled = is_disabled || this.is_open() === false;
        }
    }

    private on_input(): void
    {
        this.colours_update();

        const before_cursor: string = this.box.value.slice(0, this.box.selectionStart);
        const column:        number = before_cursor.length - (before_cursor.lastIndexOf('\n') + 1);

        if (column < 20) {                                  // a new line after a very long one: scroll back to the left
            this.form.querySelector<HTMLElement>('.scroll')!.scrollLeft = 0;
        }
    }

    private on_key(event: KeyboardEvent): void
    {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            if (this.run.disabled === false) {
                this.form.requestSubmit();
            }
        }
        else if (event.key === 'Tab' && event.shiftKey === false && this.tab_leaves === false) {
            event.preventDefault();
            document.execCommand('insertText', false, TAB);             // old, but the only way that keeps Ctrl+Z working
        }
        this.tab_leaves = event.key === 'Escape';
    }

    /* The colours, and one "MariaDB [electro2077]> " or "->" for each line you type. */
    private line_update(): void
    {
        const prompt: string = prompt_text(this.marks.dataset.database!);
        const lines:  number = this.line.value.split('\n').length;

        this.line_colours.innerHTML = colours_html(this.line.value);
        this.marks.textContent      = prompt + ('\n' + arrow_text(prompt)).repeat(lines - 1);
    }

    private line_set(text: string): void
    {
        this.line.value = text;
        this.line_update();
    }

    private on_line_input(): void
    {
        this.steps_back = 0;                                // you changed it, so it's a new command now
        this.line_update();
    }

    /* Enter runs it if there is a ";" at the end. If not, it starts a new line, same as in the terminal. */
    private on_line_key(event: KeyboardEvent): void
    {
        if (event.isComposing) {                            // Enter only picks a word from the list of the keyboard here
            return;
        }

        const has_selection: boolean = this.line.selectionStart !== this.line.selectionEnd;

        if (event.key === 'Enter' && event.shiftKey === false) {
            const is_forced: boolean = event.ctrlKey || event.metaKey;
            const is_empty:  boolean = this.line.value.trim() === '';

            if (is_empty || is_forced || sql_is_complete(this.line.value) || sql_is_clear(this.line.value)) {
                event.preventDefault();
                if (sql_is_clear(this.line.value)) {
                    this.on_clear();
                }
                else if (is_empty === false && this.run.disabled === false) {
                    void this.line_run(this.line.value);
                }
            }
        }
        else if (event.key === 'c' && event.ctrlKey && has_selection === false) {               // Ctrl+C throws the line away
            event.preventDefault();
            this.steps_back = 0;
            this.line_set('');
        }
        else if (event.key === 'ArrowUp' && this.line.value.slice(0, this.line.selectionStart).includes('\n') === false) {
            event.preventDefault();
            this.command_recall(this.steps_back + 1);
        }
        else if (event.key === 'ArrowDown' && this.line.value.slice(this.line.selectionEnd).includes('\n') === false) {
            event.preventDefault();
            this.command_recall(this.steps_back - 1);
        }
    }

    /* Put an older command into the prompt. Step 0 is what you were typing yourself. */
    private command_recall(steps_back: number): void
    {
        const commands: string[] = [];

        for (const command of [...this.old_commands, ...commands_read(this.runs)]) {
            if (command !== commands[commands.length - 1]) {                                    // the same one twice in a row counts once
                commands.push(command);
            }
        }
        if (steps_back < 0 || steps_back > commands.length || this.line.readOnly) {
            return;
        }
        if (this.steps_back === 0) {
            this.line_draft = this.line.value;
        }

        this.steps_back = steps_back;
        this.line_set(steps_back === 0 ? this.line_draft : commands[commands.length - steps_back]);
        this.line.setSelectionRange(this.line.value.length, this.line.value.length);
        this.prompt_show();
    }

    private async line_run(sql: string): Promise<void>
    {
        const values: FormData = new FormData(this.form);                                       // also has the open transaction and the switch

        values.set('sql', sql);
        if (await this.page_swap(values)) {
            this.steps_back = 0;
            this.line_set('');
        }
        this.prompt_show();
    }

    /* The Clear button, or "clear" typed in the prompt. If a transaction is open, ask how to end it first. */
    private on_clear(): void
    {
        if (this.run.disabled) {
            return;
        }
        if (this.is_open()) this.ask.showModal();           // the answer comes in on_ask()
        else                void this.history_clear();
    }

    private async on_ask(event: MouseEvent): Promise<void>
    {
        const button: null | HTMLButtonElement = (event.target as HTMLElement).closest<HTMLButtonElement>('button');

        if (button === null) {
            return;
        }
        this.ask.close();
        if (button.value === '' || this.run.disabled) {     // '' ==> Cancel
            return;
        }

        const values: FormData = new FormData(this.form);
        values.set('action', button.value);

        const is_answered: boolean = await this.page_swap(values);
        if (is_answered && this.is_open() === false && this.status.querySelector('.error') === null) {
            const ending: ChildNode[] = [...this.status.childNodes];        // "COMMIT saved 1 row."

            await this.history_clear();
            this.status.prepend(...ending);                 // the history is empty now, so this is the only place that says it
        }
    }

    private async history_clear(): Promise<void>
    {
        const values: FormData = new FormData(this.form);

        values.set('sql', 'clear');
        if (await this.page_swap(values) && sql_is_clear(this.line.value)) {
            this.steps_back = 0;
            this.line_set('');
        }
    }

    /* Were the cheat sheet and the sample queries folded the last time? */
    private folds_load(): void
    {
        for (const sheet of this.form.querySelectorAll<HTMLDetailsElement>('details.sheet')) {
            sheet.open = saved_read(FOLD_SAVED + sheet.id) !== 'closed';
            sheet.addEventListener('toggle', this.on_fold.bind(this));
        }
    }

    private on_fold(event: Event): void
    {
        const sheet: HTMLDetailsElement = event.currentTarget as HTMLDetailsElement;

        saved_write(FOLD_SAVED + sheet.id, sheet.open ? 'open' : 'closed');
    }

    /* Only for typing in the prompt: scroll down to it, or it disappears under its own output. The Run button doesn't scroll. */
    private prompt_show(): void
    {
        this.history.scrollTop  = this.history.scrollHeight;
        this.history.scrollLeft = 0;
    }

    /* Click anywhere in the history and you can type, like in a terminal. But not if you just selected some text to copy it. */
    private on_history_click(): void
    {
        if (document.activeElement !== this.line && String(window.getSelection()) === '') {
            this.line.focus({ preventScroll: true });
        }
    }

    private on_click(event: MouseEvent): void
    {
        const example: null | HTMLElement = (event.target as HTMLElement).closest<HTMLElement>('[data-sql]');

        if (example !== null) {
            this.box.focus();                               // also scrolls up to the editor
            this.box.select();
            document.execCommand('insertText', false, example.dataset.sql!);        // so Ctrl+Z brings back what you had
        }
    }

    /* Enter in a slider, a switch or a Table/Terminal choice would press Run. That's how forms work, but here it runs SQL by mistake. */
    private on_form_key(event: KeyboardEvent): void
    {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
            event.preventDefault();
        }
    }

    private on_font(): void
    {
        this.font_set(Number(this.font.value));
        saved_write(FONT_SAVED, this.font.value);
    }

    private font_set(size: number): void
    {
        const history:   HTMLElement = this.history;
        const place:     number      = history.scrollTop / history.scrollHeight;                                // stay at about the same line
        const at_bottom: boolean     = history.scrollHeight - history.clientHeight - history.scrollTop < 2;     // and keep the prompt in sight

        this.font.value        = String(size);              // the slider keeps it between FONT_MIN and FONT_MAX
        history.style.fontSize = this.font.value + 'px';
        history.scrollTop      = at_bottom ? history.scrollHeight : place * history.scrollHeight;
    }

    private height_set(height: number): void
    {
        const rounded: number = Math.round(Math.max(HEIGHT_MIN, height));

        this.history.style.height = rounded + 'px';
        this.grip.setAttribute('aria-valuenow', String(rounded));
        saved_write(HEIGHT_SAVED, String(rounded));
    }

    /* Back to the height from the CSS, that one follows the size of the window. */
    private height_reset(): void
    {
        this.history.style.height = '';
        this.grip.setAttribute('aria-valuenow', String(this.history.offsetHeight));
        saved_write(HEIGHT_SAVED, '');
    }

    private on_drag_start(event: PointerEvent): void
    {
        if (event.button === 0) {
            this.drag_from = this.history.offsetHeight - event.pageY;       // pageY ==> still right if the page scrolls during the drag
            this.grip.setPointerCapture(event.pointerId);                   // we also get the moves outside of the bar
        }
    }

    private on_drag(event: PointerEvent): void
    {
        if (this.grip.hasPointerCapture(event.pointerId)) {
            this.height_set(this.drag_from + event.pageY);
        }
    }

    private on_grip_key(event: KeyboardEvent): void
    {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();                                         // or the page scrolls
            this.height_set(this.history.offsetHeight + (event.key === 'ArrowDown' ? HEIGHT_STEP : -HEIGHT_STEP));
        }
    }

    private size_load(): void
    {
        const height: number = Number(saved_read(HEIGHT_SAVED));            // nothing saved ==> 0

        this.font_set(Number(saved_read(FONT_SAVED)) || FONT_NORMAL);
        if (height > 0) this.height_set(height);
        else            this.height_reset();
    }

    private on_change(event: Event): void
    {
        const input: HTMLInputElement = event.target as HTMLInputElement;

        if (input.name === 'view') {
            this.history.dataset.view = input.value;
            this.newest_show();
            saved_write(VIEW_SAVED, input.value);
        }
        this.mode_update();
    }

    private view_load(): void
    {
        const view: null | string = saved_read(VIEW_SAVED);

        if (view === 'terminal') {
            this.form.querySelector<HTMLInputElement>('[name=view][value=terminal]')!.checked = true;
            this.history.dataset.view = view;
        }
    }

    private async on_submit(event: SubmitEvent): Promise<void>
    {
        event.preventDefault();
        await this.page_swap(new FormData(this.form, event.submitter));             // event.submitter ==> also says if it was ROLLBACK or COMMIT
    }

    /* Swap in only what is new, so the page doesn't jump, and a refresh doesn't run the SQL again.  values = undefined ==> run nothing, only look
     * Return false if there was no answer. */
    private async page_swap(values: undefined | FormData): Promise<boolean>
    {
        this.buttons_disable(true);

        try {
            const answer: Response           = await fetch('/mysql', { method: values === undefined ? 'GET' : 'POST', body: values });
            const page:   Document           = new DOMParser().parseFromString(await answer.text(), 'text/html');
            const runs:   null | HTMLElement = page.querySelector<HTMLElement>('#runs');
            const marks:  null | HTMLElement = page.querySelector<HTMLElement>('#marks');
            const decide: null | HTMLElement = page.querySelector<HTMLElement>('#decide');
            const status: null | HTMLElement = page.querySelector<HTMLElement>('#status');

            if (runs === null || marks === null || decide === null || status === null) {
                throw new Error('something is missing in the answer');
            }
            this.history_update(runs);
            this.marks.dataset.database = marks.dataset.database;
            this.line_update();
            this.decide.replaceWith(decide);
            this.decide = decide;
            this.status.replaceChildren(...status.childNodes);
            return true;
        }
        catch {
            this.message_show('No answer from the website. Is npm run dev still running? Load this page again to see if a transaction is still open.');
            return false;
        }
        finally {
            this.buttons_disable(false);
            this.transaction_update();
        }
    }

    /* Add the new runs at the end and take away the forgotten ones. The history doesn't scroll, you keep looking at the same lines. */
    private history_update(fresh: HTMLElement): void
    {
        const place:     number             = this.history.scrollTop;
        const shown:     Set<string>       = new Set();
        const forgotten: HTMLElement[]     = [];
        let   stays:     null | HTMLElement = null;         // the last run that is in both, we measure how far it moves

        for (const old of this.runs.querySelectorAll<HTMLElement>('.run-block, .empty')) {
            const id: string = old.dataset.run ?? '';

            if (fresh.querySelector(`[data-run="${id}"]`) !== null) {
                shown.add(id);
                stays = old;
            }
            else {
                forgotten.push(old);
            }
        }

        const top_before: number = stays?.offsetTop ?? 0;
        for (const old of forgotten) {
            this.old_commands.push(...commands_read(old));
            old.remove();
        }
        for (const run of fresh.querySelectorAll<HTMLElement>('.run-block, .empty')) {
            if (shown.has(run.dataset.run ?? '') === false) {
                this.runs.append(run);
            }
        }
        this.history.scrollTop = place + (stays?.offsetTop ?? 0) - top_before;
    }

    /* For when the page opens, and for Table/Terminal. Scroll the history to the newest run. A short one ends at the bottom of the box, a long one starts at the top. */
    private newest_show(): void
    {
        const newest: null | HTMLElement = this.runs.querySelector<HTMLElement>('.run-block:last-child');

        if (newest !== null) {
            const has_error: boolean = newest.querySelector('.error') !== null;     // an error is always the last thing in a run, show that

            this.history.scrollTop  = has_error ? this.history.scrollHeight : newest.offsetTop;
            this.history.scrollLeft = 0;
        }
    }
}

export function editor_start(): void
{
    const form: null | HTMLFormElement = document.querySelector<HTMLFormElement>('#console');

    if (form !== null) {                                    // null ==> this visitor may not use the page
        new SQL_Editor(form);
    }
}

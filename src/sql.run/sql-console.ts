






import type * as mysql2         from 'mysql2/promise';      // import "type" ==> only the declarations, nothing is loaded while the code runs
import { canEdit }              from '../pages.wip/todo';
import { G12_connectAlone }     from '../sql.queries/.db';
import { sql_split, sql_without_comments }  from './sql-split';






/*
 * ┌───────────────────────────────────────────────────┐
 * │  SQL CONSOLE: runs what you type on /mysql        │
 * └───────────────────────────────────────────────────┘
 *
 * 1. You type some SQL and press Run, or Enter in the history. src/pages/mysql.astro gives the text to sql_run().
 * 2. sql_split() cuts the text at every ";" into single statements (sql-split.ts).
 * 3. MariaDB runs them one after the other. If one has an error, the rest doesn't run, same as in the terminal.
 * 4. The run goes to the end of `store.history`. The page shows all of it above the editor, as tables or like the
 *    terminal (sql-terminal.ts). It's only in memory: stop npm run dev, and it's gone.
 *
 * With “TRANSACTION - wrap” on, the first statement gets a START TRANSACTION in front of it, a SELECT too.
 * That transaction stays open after the run, so the next runs don't get another one. You decide at the end:
 *
 *      Run  ==>  Run  ==>  Run  ==>  COMMIT        all of it is saved
 *                               ==>  ROLLBACK      all of it is undone
 *
 * A transaction belongs to one connection. So while it is open, we keep that connection in `store.open`,
 * and the next run uses the same one. If you forget about it, it is undone after IDLE_MINUTES,
 * because the shop can't sell a part as long as you hold its row.
 *
 * MariaDB saves some statements right away, and everything before them too: DROP, ALTER, CREATE, TRUNCATE...
 * ROLLBACK can't bring those back. So they are refused while a transaction is on.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type T_Column = {
    name:        string;
    is_number:   boolean;       // numbers go to the right side
    is_nullable: boolean;
};

export type T_Table = {
    columns:  T_Column[];
    rows:     (null | string)[][];
    has_more: boolean;          // there were more than ROWS_MAX rows
};

export type T_Result = {
    sql:      string;
    database: string;               // the one that was open, the terminal shows it in front of the statement
    by_page:  boolean;              // true ==> a START TRANSACTION, COMMIT or ROLLBACK that you didn't type
    seconds:  number;
    table:    undefined | T_Table;
    changed:  undefined | number;   // how many rows an INSERT, UPDATE or DELETE changed
    info:     string;               // 'Rows matched: 1  Changed: 1  Warnings: 0'
    skipped:  undefined | string;   // why we didn't run it
    error:    undefined | string;
};

export type T_Run = T_Result[];     // everything that one press of Run did

export type T_Answer = {
    message:  string;               // one sentence below the editor, or ''
    is_error: boolean;
};

export type T_Ending = 'COMMIT' | 'ROLLBACK';

type T_Session = {
    id:       string;               // the page sends it back, so a COMMIT can never hit another transaction than the one you saw
    conn:     mysql2.Connection;
    database: string;
    is_open:  boolean;              // is there a transaction right now? MariaDB tells us after every statement
    changed:  number;               // rows changed since START TRANSACTION
    ends_at:  number;               // when it is undone by itself
    timer:    undefined | NodeJS.Timeout;
};

type T_Store = {
    open:    undefined | T_Session;
    queue:   Promise<unknown>;      // one job at a time, two runs must not mix on one connection
    history: T_Run[];               // the past runs, the newest is the last one
    forgotten: number;              // how many old runs were dropped from the front of it
    born:      number;              // when this store was made. After a restart the runs count from 0 again, this keeps them apart
};

type T_QueryAnswer = [unknown, undefined | mysql2.FieldPacket[] | mysql2.FieldPacket[][]];




// ══════════════════════════════════════════════
// MARK: - Settings

const ROWS_MAX:     number = 500;       // rows shown for one statement
const BYTES_SHOWN:  number = 32;        // of a file saved in the database
const SECONDS_MAX:  number = 10;       // after that, MariaDB stops the statement
const RUNS_MAX:     number = 50;        // the history forgets older runs
const HISTORY_ROWS: number = 1500;      // and also when all its tables together have more rows than this, or the page gets slow
export const IDLE_MINUTES: number = 10; // an open transaction without a new run is undone after this

const NUMBER_TYPES: Set<number> = new Set([0, 1, 2, 3, 4, 5, 8, 9, 246]);       // the codes MariaDB uses for INT, DECIMAL, DOUBLE...

// Vite loads this file again after every edit. globalThis stays the same, so an open transaction isn't forgotten.
const global_store: { __sqlConsole?: T_Store } = globalThis as { __sqlConsole?: T_Store };
const store:        T_Store                    = global_store.__sqlConsole ?? { open: undefined, queue: Promise.resolve(), history: [], forgotten: 0, born: Date.now() };
store.history   ??= [];                                     // a store from an older version of this file doesn't have these three
store.forgotten ??= 0;
store.born      ??= Date.now();
global_store.__sqlConsole = store;




// ══════════════════════════════════════════════
// MARK: - Who may use it

const ANY_DEVICE:    boolean = true;    // false ==> only a browser on the computer that runs the dev server
const TUNNEL_HEADER: RegExp  = /^(forwarded|x-forwarded-.+|x-real-ip|x-original-.+|cf-.+)$/;

/* Does the form come from our own page? Else any website you visit could send SQL to this one. */
function is_own_page(request: Request): boolean
{
    const host:   null | string = request.headers.get('host');
    const origin: null | string = request.headers.get('origin');
    return request.method === 'GET' || origin === `http://${host}` || origin === `https://${host}`;
}

/**
 * This page can read and delete everything, password hashes too.
 * With ANY_DEVICE, everybody who can open the dev server can do that: the whole Wi-Fi, and whoever has the link of a tunnel.
 * A built website (npm run build) never opens it.
 *
 * Without ANY_DEVICE, a tunnel needs its own check. It also runs on this computer, so it can look like a browser here.
 * But it adds one of the headers above.
 */
export function can_use_console(request: Request, address: string): boolean
{
    if (ANY_DEVICE) {
        return import.meta.env.DEV && is_own_page(request);
    }

    for (const name of request.headers.keys()) {
        if (TUNNEL_HEADER.test(name)) {
            return false;
        }
    }
    return canEdit(request, address);
}




// ══════════════════════════════════════════════
// MARK: - Reading the SQL

const IS_READ:       RegExp = /^(SELECT|WITH|VALUES|SHOW|DESCRIBE|DESC|EXPLAIN)\b/i;
const IS_CHANGE:     RegExp = /^(INSERT|UPDATE|DELETE|REPLACE)\b/i;
const IS_SAVEPOINT:  RegExp = /^(SAVEPOINT|RELEASE)\b/i;
const IS_START:      RegExp = /^(START\s+TRANSACTION|BEGIN(\s+WORK)?)$/i;
const IS_END:        RegExp = /^(COMMIT|ROLLBACK)\b/i;
const IS_USE:        RegExp = /^USE\b/i;
const WRITES_A_FILE: RegExp = /\bINTO\s+(OUTFILE|DUMPFILE)\b/i;

/* Return why this statement can't run inside a transaction, and undefined if it can. */
function refusal_find(sql: string): undefined | string
{
    const words: string = sql_without_comments(sql);

    if (WRITES_A_FILE.test(words) === false) {
        for (const allowed of [IS_READ, IS_CHANGE, IS_SAVEPOINT, IS_START, IS_END]) {
            if (allowed.test(words)) {
                return undefined;
            }
        }
    }

    const first_word: string = words.match(/^\w+/)?.[0].toUpperCase() ?? 'This';
    const first_step: string = store.open === undefined ? 'To run it,' : 'To run it, first end this transaction, then';
    return `Nothing was run. ${first_word} has a typo, or it is something that ROLLBACK can't undo. ${first_step} turn off “TRANSACTION - wrap”.`;
}

/* The first statement gets a START TRANSACTION, a SELECT too. Only not if you typed it yourself, or if you typed the COMMIT or ROLLBACK. */
function needs_transaction(sql: string): boolean
{
    const words: string = sql_without_comments(sql);

    return IS_START.test(words) === false && IS_END.test(words) === false;
}




// ══════════════════════════════════════════════
// MARK: - Results

function result_new(sql: string, database: string): T_Result
{
    return {
        sql:      sql,
        database: database,
        by_page:  false,
        seconds:  0,
        table:    undefined,
        changed:  undefined,
        info:     '',
        skipped:  undefined,
        error:    undefined,
    };
}

function answer_message(message: string, is_error: boolean): T_Answer
{
    return { message: message, is_error: is_error };
}

function error_text(error: unknown): string
{
    const { errno, sqlState, sqlMessage, code, message } = error as { errno?: number; sqlState?: string; sqlMessage?: string; code?: string; message?: string };

    if (sqlMessage !== undefined) {
        return `ERROR ${errno} (${sqlState}): ${sqlMessage}`;           // the same line as in the terminal
    }
    if (code === 'ECONNREFUSED') {
        return 'MariaDB is not running, or .env has the wrong port.';
    }
    return message || code || 'Unknown error';
}

function rows_text(count: number): string
{
    if (count === 1) return '1 changed row';
    else             return count + ' changed rows';
}

function cell_text(value: unknown): null | string
{
    if (value === null)         return null;
    if (Buffer.isBuffer(value)) {                                       // bytes, not a text
        const start: string = '0x' + value.toString('hex', 0, BYTES_SHOWN);
        return value.length > BYTES_SHOWN ? `${start}... (${value.length} bytes)` : start;      // a photo in ticket_file would fill the whole page
    }
    return String(value);
}

function table_read(rows: unknown[][], fields: mysql2.FieldPacket[]): T_Table
{
    const table: T_Table = { columns: [], rows: [], has_more: rows.length > ROWS_MAX };

    for (const field of fields) {
        table.columns.push({
            name:        field.name,
            is_number:   NUMBER_TYPES.has(field.type ?? -1),
            is_nullable: (Number(field.flags) & 1) === 0,               // the first bit of flags means NOT NULL
        });
    }
    for (const row of rows.slice(0, ROWS_MAX)) {
        table.rows.push(row.map(cell_text));
    }
    return table;
}




// ══════════════════════════════════════════════
// MARK: - History

function rows_count(run: T_Run): number
{
    let count: number = 0;

    for (const result of run) {
        count += result.table?.rows.length ?? 0;
    }
    return count;
}

/* Add a run at the end, and forget the oldest ones if there are too many. The newest one always stays. */
function history_add(run: T_Run): void
{
    store.history.push(run);

    let rows: number = 0;
    for (const old of store.history) {
        rows += rows_count(old);
    }
    while (store.history.length > 1 && (store.history.length > RUNS_MAX || rows > HISTORY_ROWS)) {
        rows -= rows_count(store.history.shift()!);
        store.forgotten += 1;
    }
}

/* A line in the history that isn't SQL. */
function history_note(text: string): void
{
    history_add([{ ...result_new('', ''), skipped: text }]);
}




// ══════════════════════════════════════════════
// MARK: - Session  (one connection, and maybe a transaction on it)

async function session_new(): Promise<T_Session>
{
    const conn:    mysql2.Connection = await G12_connectAlone();
    const session: T_Session         = {
        id:       crypto.randomUUID(),
        conn:     conn,
        database: '',
        is_open:  false,
        changed:  0,
        ends_at:  0,
        timer:    undefined,
    };

    function on_connection_lost(): void                     // MariaDB was stopped, for example. Without this, Node would stop the whole website
    {
        session_close(session);
    }
    conn.on('error', on_connection_lost);

    await conn.query(`SET max_statement_time = ${SECONDS_MAX},
                          innodb_lock_wait_timeout = 5,
                          sql_select_limit = ${ROWS_MAX + 1}`);         // one more than we show, so we know if there are more
    await session_update(session);
    return session;
}

/* Closing the connection also undoes what wasn't committed. MariaDB does that by itself. */
function session_close(session: T_Session, why: string = 'The connection to MariaDB closed.'): void
{
    if (session.is_open) {                                  // nobody typed COMMIT or ROLLBACK, so the history has to say how it ended
        history_note(why + ' Everything that was not committed is undone.');
    }

    clearTimeout(session.timer);
    session.is_open = false;
    session.conn.destroy();

    if (store.open === session) {
        store.open = undefined;
    }
}

/* Keep the connection for the next run, and start the clock again. */
function session_keep(session: T_Session): void
{
    function on_idle(): void
    {
        void in_queue(async function (): Promise<void> {
            if (Date.now() >= session.ends_at) {            // a run that came in just before has moved it
                session_close(session, `Nothing was run for ${IDLE_MINUTES} minutes.`);
            }
        });
    }

    clearTimeout(session.timer);
    session.ends_at = Date.now() + IDLE_MINUTES * 60_000;
    session.timer   = setTimeout(on_idle, IDLE_MINUTES * 60_000);
    session.timer.unref();                                  // don't keep the dev server alive only for this
    store.open      = session;
}

/* Ask MariaDB what is open. We don't guess it from the SQL, because an error or a DROP can end a transaction too. */
async function session_update(session: T_Session): Promise<void>
{
    const [rows] = await session.conn.query('SELECT DATABASE(), @@in_transaction') as unknown as [[null | string, number | string][]];

    session.database = rows[0][0] ?? '(none)';
    session.is_open  = Number(rows[0][1]) === 1;
    if (session.is_open === false) {
        session.changed = 0;
    }
}

/* Wait until the job before is done, then run this one. */
function in_queue<T>(job: () => Promise<T>): Promise<T>
{
    const done: Promise<T> = store.queue.then(job);
    store.queue = done.catch(function (): void {});         // an error belongs to the one who asked, the next job still runs
    return done;
}




// ══════════════════════════════════════════════
// MARK: - Running

/* Run one statement. An error doesn't throw, it is written into the result. */
async function statement_run(session: T_Session, sql: string, by_page: boolean): Promise<T_Result>
{
    const result: T_Result = { ...result_new(sql, session.database), by_page: by_page };
    const start:  number   = performance.now();

    try {
        let [answer, fields] = await session.conn.query(sql) as unknown as T_QueryAnswer;
        result.seconds = (performance.now() - start) / 1000;

        if (fields !== undefined && Array.isArray(fields[0])) {         // CALL can return more than one table, we show the first
            answer = (answer as unknown[])[0];
            fields = fields[0];
        }

        if (Array.isArray(answer) && fields !== undefined) {
            result.table = table_read(answer as unknown[][], fields as mysql2.FieldPacket[]);
        }
        else {
            const header:  mysql2.ResultSetHeader  = answer as mysql2.ResultSetHeader;
            const changed: null | RegExpMatchArray = (header.info ?? '').match(/Changed: (\d+)/);

            result.info = (header.info ?? '').trim();
            if (IS_CHANGE.test(sql_without_comments(sql))) {
                result.changed   = changed ? Number(changed[1]) : header.affectedRows;      // affectedRows also counts rows that already had the new value
                session.changed += result.changed;
            }
        }
    }
    catch (error: unknown) {
        result.seconds = (performance.now() - start) / 1000;
        result.error   = error_text(error);
    }

    await session_update(session);
    return result;
}

async function statements_run(session: T_Session, statements: string[], transactionize: boolean, run: T_Run): Promise<string>
{
    for (const sql of statements) {
        if (session.is_open && IS_START.test(sql_without_comments(sql))) {          // a second START would save everything above it
            run.push({ ...result_new(sql, session.database), skipped: 'Skipped, a transaction is already open' });
            continue;
        }
        if (transactionize && session.is_open === false && needs_transaction(sql)) {
            run.push(await statement_run(session, 'START TRANSACTION', true));
            if (session.is_open === false) {
                return 'The transaction could not be started, so nothing was run.';
            }
        }

        const was_open: boolean  = session.is_open;
        const result:   T_Result = await statement_run(session, sql, false);
        run.push(result);

        if (result.error !== undefined) {
            if (was_open && session.is_open === false) {                            // a deadlock, for example
                return 'MariaDB ended the transaction because of this error, and undid everything in it.';
            }
            return '';
        }
    }
    return '';
}

/* We didn't run it. The history has to say that too, or you type a line there, press Enter, and nothing happens. */
function run_refuse(text: string, why: string): T_Answer
{
    history_add([{ ...result_new(text.trim().replace(/;$/, ''), database_show()), error: why }]);
    return answer_message(why, true);
}

async function run_job(text: string, transactionize: boolean, session_id: string): Promise<T_Answer>
{
    if (session_id !== '' && store.open?.id !== session_id) {
        return run_refuse(text, 'Your transaction is not open anymore, so it was undone or somebody ended it in another tab. Nothing was run now. Run it again to start a new one.');
    }

    const statements: string[] = sql_split(text);
    if (statements.length === 0) {
        return answer_message('There is no SQL to run.', false);
    }
    if (transactionize || store.open !== undefined) {
        for (const sql of statements) {
            const refused: undefined | string = refusal_find(sql);
            if (refused !== undefined) {
                return run_refuse(text, refused);
            }
        }
    }

    let session: undefined | T_Session = store.open;
    let is_broken: boolean             = false;
    const run:   T_Run                 = [];
    try {
        session ??= await session_new();

        const message: string = await statements_run(session, statements, transactionize, run);
        return answer_message(message, message !== '');
    }
    catch (error: unknown) {                                // no connection, or it broke in the middle
        is_broken = true;
        run.push({ ...result_new(run.length === 0 ? text.trim().replace(/;$/, '') : '', database_show()), error: error_text(error) });
        return answer_message(error_text(error), true);
    }
    finally {
        history_add(run);
        if (session !== undefined) {
            if (session.is_open && is_broken === false) session_keep(session);
            else                                        session_close(session);
        }
    }
}

async function end_job(ending: T_Ending, session_id: string): Promise<T_Answer>
{
    const session: undefined | T_Session = store.open;

    if (session === undefined || session.id !== session_id) {
        return answer_message('This transaction is not open anymore, so there is nothing to ' + ending + '.', true);
    }

    const changed: number = session.changed;
    try {
        const result: T_Result = await statement_run(session, ending, true);
        history_add([result]);

        if (result.error !== undefined)  return answer_message(result.error + ' Nothing was saved.', true);
        if (ending === 'COMMIT')         return answer_message(`COMMIT saved ${rows_text(changed)}.`, false);
        return                                  answer_message(`ROLLBACK undid ${rows_text(changed)}. Nothing was saved.`, false);
    }
    catch (error: unknown) {
        return answer_message(error_text(error) + ' Check your data, the connection broke during ' + ending + '.', true);
    }
    finally {
        session_close(session);
    }
}




// ══════════════════════════════════════════════
// MARK: - For the page

export function sql_run(text: string, transactionize: boolean, session_id: string): Promise<T_Answer>
{
    return in_queue(function (): Promise<T_Answer> { return run_job(text, transactionize, session_id); });
}

export function transaction_end(ending: T_Ending, session_id: string): Promise<T_Answer>
{
    return in_queue(function (): Promise<T_Answer> { return end_job(ending, session_id); });
}

/* Forget all past runs. Not while a transaction is open, or you forget what is still waiting for COMMIT or ROLLBACK. */
export function history_clear(): Promise<T_Answer>
{
    return in_queue(async function (): Promise<T_Answer> {
        if (store.open !== undefined) {
            return answer_message('A transaction is still open. Choose ROLLBACK or COMMIT first, then clear the history.', true);
        }
        store.forgotten += store.history.length;            // so a new run never gets the id of an old one
        store.history    = [];
        return answer_message('', false);
    });
}

/* The database that the next statement runs in. The prompt shows it. A new connection always starts in the one from .env */
export function database_show(): string
{
    return store.open?.database || process.env.DB_NAME || 'electro2077';
}

/* The open transaction, for the ROLLBACK and COMMIT buttons. undefined ==> none is open. */
export function transaction_show(): undefined | { id: string; changed: string; ends_at: Date }
{
    if (store.open === undefined) {
        return undefined;
    }
    return { id: store.open.id, changed: rows_text(store.open.changed), ends_at: new Date(store.open.ends_at) };
}

/* The past runs, for the box above the editor. A run keeps its id, so the browser knows which ones it already shows. */
export function history_show(): { id: string; run: T_Run }[]
{
    const list: { id: string; run: T_Run }[] = [];

    for (const [index, run] of store.history.entries()) {
        list.push({ id: `${store.born}-${store.forgotten + index}`, run: run });
    }
    return list;
}








import type { Connection, ConnectionOptions, Pool, PoolConnection }   from 'mysql2/promise';        // import "type" ==> only the declarations, nothing is loaded while the code runs
import { readFileSync }                                               from 'node:fs';
import mysql                                                          from 'mysql2/promise';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  DB:  our connection to MariaDB                       │
 * └───────────────────────────────────────────────────────┘
 *
 * You only need these two:
 *
 *      query()           runs one SQL command, and gives back the rows
 *      transaction()     runs a few of them together. Either all of them are saved, or none
 *
 * 1. The first page that needs the database loads this file, and engine_make() makes a pool: a few open connections that everybody shares.
 * 2. query() takes any free connection from the pool.
 * 3. transaction() keeps one connection for itself until the end, because START TRANSACTION only counts for the connection that said it.
 *
 * The SQL itself is in the files next to this one.
 */


// ══════════════════════════════════════════════
// MARK: - Types

/* Something that can run SQL: the whole pool, or the one connection of a transaction. */
export type DB_TConn = {
    query <T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
    insert             (sql: string, params:  unknown[]): Promise<number>;  // for an INSERT, gives back the id of the new row
};

type DB_TWork<T> = (db: DB_TConn) => Promise<T>;            // what the caller wants to do inside of a transaction

type DB_TEngine = DB_TConn & {
    transaction<T>(work: DB_TWork<T>): Promise<T>;
};

/* What mysql2 has: the pool and a single connection both answer with [result, fields]. */
type DB_TRunner   = { query(sql: string, params: unknown[]): Promise<[unknown, unknown]> };
type DB_TInserted = { insertId: number };
type DB_TErrno    = { errno?: number };
type DB_TCache    = { __electroEngine?: DB_TEngine };




// ══════════════════════════════════════════════
// MARK: - Settings

/* .env fills in what isn't set already. It's fine if there is no .env, then we use the values below. */
try {
    process.loadEnvFile('.env');
}
catch {
}

/* An empty setting counts as missing, so || and not ?? */
function env(key: string, fallback: string = ''): string { return process.env[key] || fallback; }

/* The certificate can be written into DB_CA, or DB_CA_FILE says where it is. On one line, its line breaks are written as \n */
function certificate_read(): string
{
    let certificate: string = env('DB_CA');

    if (certificate === '' && env('DB_CA_FILE') !== '') {
        certificate = readFileSync(env('DB_CA_FILE'), 'utf8');
    }
    return certificate.replace(/\\n/g, '\n');
}

/* Encryption, only for a database on another computer. */
function tls_options(): ConnectionOptions['ssl']
{
    if (env('DB_SSL') !== 'true') return undefined;

    const certificate: string = certificate_read();
    if (certificate !== '') return { ca: certificate, rejectUnauthorized: true };

    console.warn('[db] DB_SSL=true without DB_CA: the connection is encrypted but the server certificate is not verified.');
    return { rejectUnauthorized: false };
}

function server_options(): ConnectionOptions
{
    return {
        host:        env('DB_HOST', '127.0.0.1'),
        port:        Number(env('DB_PORT', '3306')),
        user:        env('DB_USER', 'root'),
        password:    env('DB_PASSWORD'),
        database:    env('DB_NAME', 'electro2077'),
        dateStrings: true,                                  // dates as text, "2026-12-31 18:30:00"
        ssl:         tls_options(),
    };
}




// ══════════════════════════════════════════════
// MARK: - Engine

/* Wrap the pool or a connection, so that both look the same to the queries. */
function conn_make(runner: DB_TRunner): DB_TConn
{
    async function query<T>(sql: string, params: unknown[] = []): Promise<T[]>
    {
        const [rows]: [unknown, unknown] = await runner.query(sql, params);
        return rows as T[];
    }
    async function insert(sql: string, params: unknown[]): Promise<number>
    {
        const [inserted]: [unknown, unknown] = await runner.query(sql, params);
        return (inserted as DB_TInserted).insertId;
    }
    return { query: query, insert: insert };
}

function engine_make(): DB_TEngine
{
    const pool: Pool = mysql.createPool({
        ...server_options(),
        connectionLimit: 5,
        decimalNumbers:  true,                              // DECIMAL as a number, not as text
    });
    const conn: DB_TConn = conn_make(pool as unknown as DB_TRunner);

    /* COMMIT if the work finishes, ROLLBACK if it throws an error. */
    async function transaction<T>(work: DB_TWork<T>): Promise<T>
    {
        const connection: PoolConnection = await pool.getConnection();

        try {
            await connection.beginTransaction();
            const result: T = await work(conn_make(connection as unknown as DB_TRunner));
            await connection.commit();
            return result;
        }
        catch (error: unknown) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();                           // always give it back, otherwise the pool is empty after 5 errors
        }
    }
    return { query: conn.query, insert: conn.insert, transaction: transaction };
}

/* Vite loads this file again after every edit. We keep the engine in globalThis, otherwise every edit would open a new pool. */
const cache:  DB_TCache  = globalThis as unknown as DB_TCache;
const engine: DB_TEngine = cache.__electroEngine ?? engine_make();

cache.__electroEngine = engine;




// ══════════════════════════════════════════════
// MARK: - For the queries

/*
 * If two customers change the same thing at the same time, MariaDB can stop one of them and ask for it again:
 *
 *      1020    Record has changed since last read
 *      1213    Deadlock found
 *
 * Nothing was saved, so we just run it again. That's why the work should only touch the database, nothing else.
 */
const RUN_AGAIN: number[] = [1020, 1213];
const TRIES_MAX: number   = 5;

export function query<T>(sql: string, params: unknown[] = []): Promise<T[]> { return engine.query<T>(sql, params); }

export async function transaction<T>(work: DB_TWork<T>): Promise<T>
{
    for (let tries: number = 1; ; tries++) {
        try {
            return await engine.transaction<T>(work);       // keep the await, without it the catch below never sees the error
        }
        catch (error: unknown) {
            const errno: number = (error as DB_TErrno).errno ?? 0;

            if (tries === TRIES_MAX)        throw error;
            if (!RUN_AGAIN.includes(errno)) throw error;
        }
    }
}

/* A connection of its own, not from the pool, for the SQL that is typed on /mysql. Whoever opens it has to close it. */
export function connectAlone(): Promise<Connection>
{
    return mysql.createConnection({
        ...server_options(),
        rowsAsArray:       true,
        supportBigNumbers: true,
        bigNumberStrings:  true,
    });
}

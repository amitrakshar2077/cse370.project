






import type * as mysql2         from 'mysql2/promise';      // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_connectAlone }     from '../src/sql.queries/.db.ts';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  DB INIT:  make the database, the first time          │
 * └───────────────────────────────────────────────────────┘
 *
 *      npm run db:init
 *
 * Run it once on a new PC, before "npm run dev". MariaDB has no electro2077 database in it yet, and the website can't work without one.
 *
 * 1. is_already_made() looks if the database is there.
 * 2. If it isn't, db.reset.ts makes it: the tables, the sample data and the sample accounts. So both scripts give you the same database.
 * 3. If it is, nothing happens, because db.reset.ts would delete it first. To start over on purpose:  npm run db:reset
 */


// ══════════════════════════════════════════════
// MARK: - Helpers

/*
 * T_Errno              the number of an error from MariaDB
 * NO_SUCH_DATABASE     1049    Unknown database. That's the one we hope for
 * is_already_made()    tries to open the database. An empty one, without any tables, doesn't count
 *                      Any other error is a real problem, like a wrong password, so it's thrown again
 */

type T_Errno = { errno?: number };

const NO_SUCH_DATABASE: number = 1049;

async function is_already_made(): Promise<boolean>
{
    try {
        const mysql_connection: mysql2.Connection  = await G12_connectAlone();
        const answer:           [unknown, unknown] = await mysql_connection.query('SHOW TABLES');
        await mysql_connection.end();

        return (answer[0] as unknown[]).length > 0;
    }
    catch (error: unknown) {
        if ((error as T_Errno).errno === NO_SUCH_DATABASE) return false;
        throw error;
    }
}




// ══════════════════════════════════════════════
// MARK: - Actual Init

/*
 * import() runs db.reset.ts, from its first line to its last. It has to stay down here: an import at the top would run it before we have looked.
 */

if (await is_already_made()) {
    console.log('The database is already there, so nothing was changed.');
    console.log('To delete it and start over with the sample data:  npm run db:reset');
}
else {
    await import('./db.reset.ts');
}

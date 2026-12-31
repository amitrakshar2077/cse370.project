






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SQL CLEAN:  the SQL without the spaces of our code   │
 * └───────────────────────────────────────────────────────┘
 *
 * In src/sql.queries/ the SQL is moved to the right, so that it lines up with the code:
 *
 *      const SQL_PINS: string = `
 *          SELECT pin_no, label
 *          FROM pin
 *      `;
 *
 * MariaDB doesn't care about those spaces, but on a page they look wrong. So before a page shows the SQL:
 *
 * 1. the empty lines go away
 * 2. every line moves to the left by the same amount, until one of them touches the edge
 */

export function sql_clean(sql: string): string
{
    const lines:    string[] = [];
    let   smallest: number   = Infinity;                    // the fewest spaces that any line starts with

    for (const line of sql.split('\n')) {
        if (line.trim() === '') {
            continue;
        }
        lines.push(line);
        smallest = Math.min(smallest, line.length - line.trimStart().length);
    }

    const clean_lines: string[] = [];
    for (const line of lines) {
        clean_lines.push(line.slice(smallest));
    }
    return clean_lines.join('\n');
}

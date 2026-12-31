






/*
 * ┌───────────────────────────────────────────────────┐
 * │  SQL SPLIT: where does a statement end?           │
 * └───────────────────────────────────────────────────┘
 *
 * The server uses this to cut the text into single statements  (sql-console.ts).
 * The browser uses it to know if Enter runs the line you typed, or only starts a new one  (sql-editor.ts).
 * So don't import anything from the server here.
 */


// ══════════════════════════════════════════════
// MARK: - Patterns

// Comments, 'texts', "texts" and `names` stay in one piece. A ";" inside one doesn't end the statement.
const PIECE: RegExp = new RegExp(
    [
        /--(?=\s|$)[^\n]*/.source,                          // -- comment
        /#[^\n]*/.source,                                   // # comment
        /\/\*[\s\S]*?(?:\*\/|$)/.source,                    // /* comment */
        /'(?:[^'\\]|\\[\s\S]|'')*(?:'|$)/.source,           // 'text'
        /"(?:[^"\\]|\\[\s\S]|"")*(?:"|$)/.source,           // "text"
        /`[^`]*(?:`|$)/.source,                             // `name`
        /[\s\S]/.source,                                    // anything else, one character at a time
    ].join('|'),
    'g',
);

// Spaces, "(" and comments in front of the first word. "/*!" and "/*M!" don't count as comments, because MariaDB runs what is inside.
const BEFORE_FIRST_WORD: RegExp = /^(?:\s|\(|--(?=\s|$)[^\n]*|#[^\n]*|\/\*(?!M?!)[\s\S]*?\*\/)+/;

const IS_SPACE_OR_COMMENT: RegExp = /^(?:\s|--\s?|#|\/\*[\s\S]*\*\/$)/;                 // for one piece. A "/*" without its end doesn't count
const IS_EXIT:             RegExp = /^(exit|quit)$/i;                                   // only the terminal knows these two, we leave them out




// ══════════════════════════════════════════════
// MARK: - Splitting

/* The statement without the comments in front of it:  '-- hi \n DROP TABLE x'  ==>  'DROP TABLE x' */
export function sql_without_comments(sql: string): string
{
    return sql.replace(BEFORE_FIRST_WORD, '');
}

/* 'SELECT 1; SELECT 2;'  ==>  ['SELECT 1', 'SELECT 2'] */
export function sql_split(text: string): string[]
{
    const pieces: string[] = text.match(PIECE) ?? [];
    const statements: string[] = [];
    let   current: string = '';

    for (const piece of [...pieces, ';']) {                 // one more ";" ends the last statement
        if (piece !== ';') {
            current += piece;
            continue;
        }

        const words: string = sql_without_comments(current).trim();
        if (words !== '' && IS_EXIT.test(words) === false) {
            statements.push(current.trim());
        }
        current = '';
    }
    return statements;
}

/* "clear" is not SQL. In a terminal it empties the window, so here it empties the history. "cls" is the same word on Windows. */
export function sql_is_clear(text: string): boolean
{
    return /^\s*(clear|cls)\s*;?\s*$/i.test(text);
}

/* Is there a ";" at the end?  'SELECT 1; -- hi'  ==>  true,  "SELECT ';"  ==>  false, that ";" is inside a text */
export function sql_is_complete(text: string): boolean
{
    const pieces: string[] = text.match(PIECE) ?? [];

    while (pieces.length > 0 && IS_SPACE_OR_COMMENT.test(pieces[pieces.length - 1])) {
        pieces.pop();
    }
    return pieces[pieces.length - 1] === ';';
}

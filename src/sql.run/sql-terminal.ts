






import type { T_Column, T_Result, T_Table }  from './sql-console';
import { arrow_text, colours_html, prompt_text }  from './sql-editor';
import { escapeHtml }                        from './sql-highlight';






/*
 * ┌───────────────────────────────────────────────────┐
 * │  TERMINAL VIEW: prints results like mariadb.exe   │
 * └───────────────────────────────────────────────────┘
 *
 *      MariaDB [electro2077]> SELECT name, price FROM component LIMIT 1;
 *      +----------------------+-------+
 *      | name                 | price |
 *      +----------------------+-------+
 *      | 10kΩ resistor, ¼ W   |  1.00 |
 *      +----------------------+-------+
 *      1 row in set (0.001 sec)
 *
 * The letters are the same as in the real one, but we add colours. So this returns HTML, and every text in it goes
 * through escapeHtml() or colours_html(). The colours are in src/pages/mysql.astro:
 *
 *      prompt    MariaDB [electro2077]>  and  ->
 *      soft      1 row in set (0.001 sec)
 *      failed    ERROR 1054 (42S22): ...
 */


// ══════════════════════════════════════════════
// MARK: - Helpers

/* How many characters we see. [...text] counts an emoji as 1, text.length counts it as 2. */
function text_width(text: string): number
{
    return [...text].length;
}

function text_pad(text: string, width: number, to_right: boolean): string
{
    const spaces: string = ' '.repeat(Math.max(0, width - text_width(text)));

    if (to_right) return spaces + text;
    else          return text + spaces;
}

function rows_text(count: number): string
{
    if (count === 1) return '1 row';
    else             return count + ' rows';
}

function coloured(class_name: 'prompt' | 'soft' | 'failed', text: string): string
{
    return `<span class="${class_name}">${escapeHtml(text)}</span>`;
}




// ══════════════════════════════════════════════
// MARK: - Table

/* mariadb.exe counts bytes here, not characters. Ω and ¼ are 2 bytes each, so a column with them gets a bit wider than needed. */
function column_width(column: T_Column, index: number, rows: (null | string)[][]): number
{
    let width: number = Buffer.byteLength(column.name);

    if (column.is_nullable) {
        width = Math.max(width, 4);                         // mariadb.exe keeps space for the word NULL, even if there is none
    }
    for (const row of rows) {
        width = Math.max(width, Buffer.byteLength(row[index] ?? 'NULL'));
    }
    return width;
}

function table_print(table: T_Table): string
{
    const widths: number[] = [];
    for (const [index, column] of table.columns.entries()) {
        widths.push(column_width(column, index, table.rows));
    }

    let line:   string = '+';                               // +------+-------+
    let header: string = '|';                               // | name | price |
    for (const [index, column] of table.columns.entries()) {
        line   += '-'.repeat(widths[index] + 2) + '+';
        header += ' ' + text_pad(column.name, widths[index], false) + ' |';
    }

    let text: string = line + '\n' + header + '\n' + line + '\n';
    for (const row of table.rows) {
        text += '|';
        for (const [index, value] of row.entries()) {
            text += ' ' + text_pad(value ?? 'NULL', widths[index], table.columns[index].is_number) + ' |';
        }
        text += '\n';
    }
    return text + line + '\n';
}




// ══════════════════════════════════════════════
// MARK: - One statement

function answer_print(result: T_Result): string
{
    const time: string = `(${result.seconds.toFixed(3)} sec)`;

    if (result.error !== undefined)       return coloured('failed', result.error) + '\n';
    if (result.skipped !== undefined)     return coloured('soft', result.skipped) + '\n';
    if (/^USE\b/i.test(result.sql))       return coloured('soft', 'Database changed') + '\n';

    if (result.table !== undefined) {
        const count: number = result.table.rows.length;
        const table: string = escapeHtml(table_print(result.table));

        if (count === 0)                  return coloured('soft', `Empty set ${time}`) + '\n';
        if (result.table.has_more)        return table + coloured('soft', `first ${count} rows in set, there are more ${time}`) + '\n';
        return table + coloured('soft', `${rows_text(count)} in set ${time}`) + '\n';
    }

    const info: string = result.info === '' ? '' : '\n' + result.info;
    return coloured('soft', `Query OK, ${rows_text(result.changed ?? 0)} affected ${time}` + info) + '\n';
}

export function terminal_print(results: T_Result[]): string
{
    let text: string = '';

    for (const result of results) {
        if (result.sql !== '') {
            const prompt: string   = prompt_text(result.database || '(none)');
            const arrow:  string   = arrow_text(prompt);
            const lines:  string[] = colours_html(result.sql).trimEnd().split('\n');

            text += coloured('prompt', prompt) + lines.join('\n' + coloured('prompt', arrow)) + ';\n';
        }
        text += answer_print(result) + '\n';
    }
    return text.trimEnd();
}

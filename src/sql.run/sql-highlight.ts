// SQL syntax highlighting for SQL shown as plain HTML (no Shiki).
// Adapted from BRAC/.rey/.astro.220/src/code.themes/claude.sql.ts, with the MySQL/MariaDB
// words this site uses and a "param" kind for the ? placeholders.
//
// tokenizeSql(text)        splits SQL into tokens
// sqlToHtml(text, classes) escapes each token and wraps it in a <span> with the class for its kind

export type SqlTokenKind = 'keyword' | 'function' | 'string' | 'number' | 'comment' | 'param' | 'quoted' | 'text';

export interface SqlToken {
  kind: SqlTokenKind;
  text: string;
}

/** CSS class per token kind; a kind left out (and "text") stays unwrapped. */
export type SqlClasses = Partial<Record<Exclude<SqlTokenKind, 'text'>, string>>;

export const SQL_KEYWORDS = new Set([
  // queries
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC',
  'AS', 'DISTINCT', 'ALL', 'ANY', 'SOME', 'WITH', 'RECURSIVE', 'UNION',
  'LIMIT', 'OFFSET', 'FETCH', 'FIRST', 'ROWS', 'TIES', 'ONLY', 'DUAL',
  'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'SEPARATOR',
  'EXPLAIN', 'PLAN', 'FOR',

  // joins
  'JOIN', 'ON', 'USING', 'NATURAL', 'INNER', 'OUTER', 'LEFT', 'RIGHT', 'FULL', 'CROSS',

  // conditions
  'AND', 'OR', 'NOT', 'IN', 'EXISTS', 'LIKE', 'BETWEEN', 'IS', 'NULL', 'TRUE', 'FALSE',

  // changing data
  'INSERT', 'INTO', 'VALUES', 'VALUE', 'UPDATE', 'SET', 'DELETE',

  // schema
  'CREATE', 'ALTER', 'ADD', 'DROP', 'DATABASE', 'TABLE', 'VIEW', 'INDEX', 'USE', 'IF',
  'REPLACE', 'DOMAIN', 'CONSTRAINT', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'UNIQUE', 'CHECK',
  'DEFAULT', 'CASCADE', 'RESTRICT', 'AUTO_INCREMENT',
  'TRIGGER', 'BEFORE', 'AFTER', 'EACH', 'ROW', 'NEW', 'OLD',

  // types and dates
  'INT', 'INTEGER', 'NUMERIC', 'DECIMAL', 'CHAR', 'VARCHAR', 'TEXT',
  'DATE', 'DATETIME', 'TIMESTAMP', 'INTERVAL', 'YEAR', 'DAY', 'CURRENT_DATE',

  // access and transactions
  'GRANT', 'REVOKE', 'TO', 'ROLE', 'OPTION',
  'START', 'TRANSACTION', 'COMMIT', 'ROLLBACK', 'SAVEPOINT',

  // looking around
  'SHOW', 'TABLES', 'COLUMNS', 'DATABASES', 'DESCRIBE', 'TRUNCATE',
]);

export const SQL_FUNCTIONS = new Set([
  'SUM', 'AVG', 'MAX', 'MIN', 'COUNT', 'GROUP_CONCAT',
  'COALESCE', 'IFNULL', 'CONCAT', 'CHAR_LENGTH', 'LENGTH', 'UPPER', 'LOWER', 'SUBSTR',
  'NOW', 'EXTRACT', 'ROUND',
]);

const TOKEN = new RegExp(
  [
    /(?<comment>--[^\n]*)/.source,
    /(?<string>'(?:[^'\n]|'')*')/.source,
    /(?<quoted>`[^`\n]*`)/.source,
    /(?<param>\?)/.source,
    /\b(?<number>\d+(?:\.\d+)?)\b/.source,
    /\b(?<word>[A-Za-z_]+)\b(?=(?<call>\s*\()?)/.source,
  ].join('|'),
  'g',
);

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Lowercase words that are more often a column than a keyword here, like users.name or tutorial.text.
const COLUMN_WORDS = new Set(['date', 'day', 'first', 'key', 'new', 'old', 'option', 'plan', 'role', 'row', 'rows', 'text', 'value', 'year']);

function kindOf(groups: Record<string, string | undefined>, anyCase: boolean): SqlTokenKind {
  if (groups.comment) return 'comment';
  if (groups.string) return 'string';
  if (groups.quoted) return 'quoted';
  if (groups.param) return 'param';
  if (groups.number) return 'number';

  const word = anyCase && !COLUMN_WORDS.has(groups.word!) ? groups.word!.toUpperCase() : groups.word!;
  if (SQL_FUNCTIONS.has(word) && (!anyCase || groups.call)) return 'function';
  if (SQL_KEYWORDS.has(word)) return 'keyword';
  if (groups.call && /^[A-Z_]+$/.test(word)) return 'function'; // an unknown UPPERCASE word before "("
  return 'text';
}

/** anyCase also colours "select": for SQL that somebody types. The project's own SQL has its keywords in capitals. */
export function tokenizeSql(text: string, anyCase = false): SqlToken[] {
  const tokens: SqlToken[] = [];
  let last = 0;

  for (const match of text.matchAll(TOKEN)) {
    const start = match.index!;
    if (start > last) tokens.push({ kind: 'text', text: text.slice(last, start) });
    tokens.push({ kind: kindOf(match.groups!, anyCase), text: match[0] });
    last = start + match[0].length;
  }
  if (last < text.length) tokens.push({ kind: 'text', text: text.slice(last) });

  return tokens;
}

export function sqlToHtml(text: string, classes: SqlClasses, anyCase = false): string {
  return tokenizeSql(text, anyCase)
    .map(({ kind, text }) => {
      const html = escapeHtml(text);
      const cls = kind === 'text' ? undefined : classes[kind];
      return cls ? `<span class="${cls}">${html}</span>` : html;
    })
    .join('');
}

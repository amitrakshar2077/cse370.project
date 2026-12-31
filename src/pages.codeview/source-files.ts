






import self   from './source-files.ts?raw';                 // this file as text, because import.meta.glob skips the file it's written in

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SOURCE FILES:  what /code shows                      │
 * └───────────────────────────────────────────────────────┘
 *
 * All the .sql files in db.init, and everything in src that is text.
 *
 * 1. Vite copies the text of those files into the build. So /code also works where the source files aren't there anymore.
 * 2. file_add() puts every file into its folder, and `root` is the folder with all of them.
 *
 * Only those two folders are in here. So no address can ever open .env, or any other file.
 *
 *
 * What belongs to /code?
 *
 *      pages/code/[...file].astro      finds the file for an address. It has to stay in pages/, that's where /code comes from
 *      pages.codeview/source-files.ts  this file, it reads the files
 *      pages.codeview/CodeView.astro   draws the page
 *      pages.codeview/FileTree.astro   the folders on the left of it
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type CODE_TFile = {
    path:  string;                                          // from the project folder, "src/lib/format.ts"
    name:  string;                                          // "format.ts"
    text:  string;
    lines: number;
};

export type CODE_TFolder = {
    path:    string;
    name:    string;
    folders: CODE_TFolder[];
    files:   CODE_TFile[];
};




// ══════════════════════════════════════════════
// MARK: - Reading the files

/*
 * Vite reads this call before the code runs. So the patterns have to be written right here, a const doesn't work.
 * A * leaves out names that start with a dot, so .db.ts and .subtypes.ts need a pattern of their own.
 */
const sources: Record<string, string> = import.meta.glob<string>(
    ['/db.init/*.sql', '/src/**/*.{astro,ts,tsx,js,jsx,mjs,css,json,md,mdx,html,svg,sql}', '/src/sql.queries/.*.ts'],
    { query: '?raw', import: 'default', eager: true },
);
sources['/src/pages.codeview/source-files.ts'] = self;




// ══════════════════════════════════════════════
// MARK: - Putting them into folders

const files: Map<string, CODE_TFile> = new Map<string, CODE_TFile>();

export const root: CODE_TFolder = { path: '', name: '', folders: [], files: [] };

function names_compare(a: string, b: string): number { return a.localeCompare(b); }

/* The folder with this name inside of `parent`. If it isn't there yet, we make it. */
function folder_get(parent: CODE_TFolder, name: string): CODE_TFolder
{
    for (const folder of parent.folders) {
        if (folder.name === name) return folder;
    }

    const path:   string       = (parent.path === '') ? name : `${parent.path}/${name}`;
    const folder: CODE_TFolder = { path: path, name: name, folders: [], files: [] };

    parent.folders.push(folder);
    return folder;
}

function file_add(path: string, source: string): void
{
    const folder_names: string[]   = path.split('/');
    const name:         string     = folder_names.pop()!;                                   // the last one is the file, all before it are folders
    const text:         string     = source.replace(/\r\n/g, '\n').trimEnd() + '\n';
    const file:         CODE_TFile = { path: path, name: name, text: text, lines: text.split('\n').length - 1 };

    let folder: CODE_TFolder = root;
    for (const folder_name of folder_names) {
        folder = folder_get(folder, folder_name);
    }

    folder.files.push(file);
    files.set(path, file);
}

for (const key of Object.keys(sources).sort(names_compare)) {
    file_add(key.slice(1), sources[key]);                   // the keys start with a slash, "/src/lib/format.ts"
}




// ══════════════════════════════════════════════
// MARK: - For the pages

export function sourceFile(path: string): undefined | CODE_TFile  { return files.get(path);                                             }
export function codeUrl   (path: string): string                  { return `/code/${path.split('/').map(encodeURIComponent).join('/')}`; }     // "[id].astro" has letters that an address can't have

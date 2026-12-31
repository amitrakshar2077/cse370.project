// The files shown on /code: db.init/*.sql and everything text-based in src/.
// Vite copies their text into the build, so /code also works from a build, without the source files beside it.
// Only these two folders are included: a URL can never reach .env or any other file.
import self from './source-files.ts?raw'; // import.meta.glob skips the file it is called from

const sources: Record<string, string> = import.meta.glob<string>(
  ['/db.init/*.sql', '/src/**/*.{astro,ts,tsx,js,jsx,mjs,css,json,md,mdx,html,svg,sql}'],
  { query: '?raw', import: 'default', eager: true },
);
sources['/src/lib/source-files.ts'] = self;

export interface SourceFile {
  /** Path from the project folder, e.g. "src/lib/db.ts". */
  path: string;
  name: string;
  text: string;
  lines: number;
}

export interface Folder {
  path: string;
  name: string;
  folders: Folder[];
  files: SourceFile[];
}

const files = new Map<string, SourceFile>();
export const root: Folder = { path: '', name: '', folders: [], files: [] };

for (const key of Object.keys(sources).sort((a, b) => a.localeCompare(b))) {
  const path = key.slice(1);
  const parts = path.split('/');
  const name = parts.pop()!;
  const text = sources[key].replace(/\r\n/g, '\n').trimEnd() + '\n';
  const file = { path, name, text, lines: text.split('\n').length - 1 };
  files.set(path, file);

  let folder = root;
  for (const part of parts) {
    let next = folder.folders.find((f) => f.name === part);
    if (!next) {
      next = { path: folder.path ? `${folder.path}/${part}` : part, name: part, folders: [], files: [] };
      folder.folders.push(next);
    }
    folder = next;
  }
  folder.files.push(file);
}

export const sourceFile = (path: string) => files.get(path);

/** Page address of a file. Names like "[id].astro" need encoding. */
export const codeUrl = (path: string) => `/code/${path.split('/').map(encodeURIComponent).join('/')}`;

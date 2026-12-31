






/*
 * ┌───────────────────────────────────────────────────────┐
 * │  UPLOADS:  files that people send with a ticket       │
 * └───────────────────────────────────────────────────────┘
 *
 * 1. Somebody picks a photo on a ticket page and presses Send. The form brings us the text and the files.
 * 2. upload_too_big() looks at the size before we read any of it. A huge file would fill the memory of the server.
 * 3. uploads_read() checks every file, and gives them back ready for the database.
 *
 * We never believe the name of a file. Anybody can rename virus.exe to photo.png.
 * But the first bytes of a real PNG are always the same, so file_type() looks at those.
 *
 * The browser checks the numbers below too (src/components/AttachFiles.astro). That's only to be nice, it can be skipped.
 */


// ══════════════════════════════════════════════
// MARK: - Settings

export const FILES_MAX:      number = 4;                    // files in one message
export const FILES_TICKET:   number = 20;                   // files in one ticket
export const FILE_MB:        number = 5;                    // MariaDB takes 16 MB in one command, and a file gets twice as long in there
export const FILE_BYTES:     number = FILE_MB * 1024 * 1024;

const FORM_BYTES: number = FILES_MAX * FILE_BYTES + 100_000;                // all the files, and some room for the text
const NAME_MAX:   number = 120;                                            // same as ticket_file.name

export const FILE_ACCEPT: string = 'image/png,image/jpeg,image/gif,image/webp,application/pdf,.txt,.log,.csv,.ino';      // what the file picker offers




// ══════════════════════════════════════════════
// MARK: - Types

export type T_FileType = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp' | 'application/pdf' | 'text/plain';

export type T_Upload = {
    name:    string;
    type:    T_FileType;
    content: Buffer;
};

export type T_Uploads = {
    files: T_Upload[];
    error: string;                                          // a sentence for the visitor, '' ==> all files are fine
};




// ══════════════════════════════════════════════
// MARK: - Checking

function is_text(content: Buffer): boolean
{
    if (content.includes(0)) {                              // a text never has a zero byte, programs and zip files are full of them
        return false;
    }
    try {
        new TextDecoder('utf-8', { fatal: true }).decode(content);          // fatal ==> throw an error if it isn't UTF-8
        return true;
    }
    catch {
        return false;
    }
}

/* What is it really?  null ==> nothing we take */
function file_type(content: Buffer): null | T_FileType
{
    const start: string = content.toString('latin1', 0, 12);                // latin1 ==> one letter for each byte

    if (start.startsWith('\x89PNG\r\n\x1a\n'))                return 'image/png';
    if (start.startsWith('\xff\xd8\xff'))                     return 'image/jpeg';
    if (start.startsWith('GIF87a') || start.startsWith('GIF89a')) return 'image/gif';
    if (start.startsWith('RIFF') && start.endsWith('WEBP'))   return 'image/webp';
    if (start.startsWith('%PDF-'))                            return 'application/pdf';
    if (is_text(content))                                     return 'text/plain';
    return null;
}

/* Take out what doesn't belong into a file name. If it's too long, cut the middle, so .png stays at the end. */
function file_name(name: string): string
{
    const clean:   string   = name.replace(/^.*[\\/]/, '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim() || 'file';
    const letters: string[] = [...clean];                   // not clean.slice(), that could cut an emoji in half

    if (letters.length <= NAME_MAX) {
        return clean;
    }
    return letters.slice(0, NAME_MAX - 13).join('') + '...' + letters.slice(-10).join('');
}




// ══════════════════════════════════════════════
// MARK: - Reading a form

/* Ask this before request.formData(). A request that doesn't say how big it is counts as too big. */
export function upload_too_big(request: Request): boolean
{
    const size: null | string = request.headers.get('content-length');

    return size === null || Number(size) > FORM_BYTES;
}

export const TOO_BIG: string = `That is too much at once. Send up to ${FILES_MAX} files, ${FILE_MB} MB each.`;

export async function uploads_read(form: FormData): Promise<T_Uploads>
{
    const files: T_Upload[] = [];

    for (const entry of form.getAll('files')) {
        if (typeof entry === 'string' || (entry.size === 0 && entry.name === '')) {     // no file picked ==> the browser sends an empty one
            continue;
        }

        const name: string = file_name(entry.name);

        if (files.length === FILES_MAX) return { files: [], error: `Send up to ${FILES_MAX} files at once.` };
        if (entry.size === 0)           return { files: [], error: `${name} is empty.` };
        if (entry.size > FILE_BYTES)    return { files: [], error: `${name} is bigger than ${FILE_MB} MB.` };

        const content: Buffer            = Buffer.from(await entry.arrayBuffer());
        const type:    null | T_FileType = file_type(content);

        if (type === null)              return { files: [], error: `${name} can’t be sent. We take pictures (PNG, JPG, GIF, WebP), PDF and text files.` };
        files.push({ name: name, type: type, content: content });
    }
    return { files: files, error: '' };
}

/* 1536  ==>  '1.5 KB' */
export function size_text(bytes: number): string
{
    if (bytes < 1024)        return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

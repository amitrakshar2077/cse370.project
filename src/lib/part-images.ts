import credits from '../../db.init/images/credits.json';    // who made which photo

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PART IMAGES:  the photos in db.init/images           │
 * └───────────────────────────────────────────────────────┘
 *
 * COMPONENT_IMAGE only has the name of the file, like 'arduino-uno-r3.jpg'. The file itself is in db.init/images/.
 *
 * 1. Vite finds all the files in that folder and gives each one an address. They also get copied into the build.
 * 2. image_url() turns the name from the database into that address.
 *    A new photo doesn't show up? Save this file again, then the running dev server looks into the folder again.
 * 3. The photos are free to use, but most of them only if we say who made them. image_credit() has that.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type IMAGE_TCredit = {
    author:  string;                                        // 'oomlout'
    license: string;                                        // 'CC BY-SA 2.0'
    source:  string;                                        // the page we got it from, the license is explained there too
};




// ══════════════════════════════════════════════
// MARK: - Finding the files

const FOLDER: string = '/db.init/images/';

/* Vite reads this call before the code runs. So the pattern has to be written right here, a const doesn't work. */
const urls: Record<string, string> = import.meta.glob<string>(
    '/db.init/images/*.{jpg,png,webp}',
    { query: '?url', import: 'default', eager: true },
);

const credit_of: Record<string, undefined | IMAGE_TCredit> = credits;




// ══════════════════════════════════════════════
// MARK: - For the pages

/* null ==> there is no such file, then the page shows "No photo yet". */
export function image_url   (image: null | string): null | string         { return (image === null) ? null : urls[FOLDER + image] ?? null; }
export function image_credit(image: string):        null | IMAGE_TCredit  { return credit_of[image] ?? null;                              }









import type * as vite from 'vite';                          // import "type" ==> only the declarations, nothing is loaded while the code runs






/*
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  FIX: /wip reloading every time it saves its list  (dev server)  │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Say you have /wip open on your PC, and your friend has it open on their phone.
 * There's a todo list on that page, and you can tick stuff on it. The whole list is just a text file, src/pages.wip/todo.md
 * Now you tick one todo, and boom, Astro reloads the page for both of you. For one tick!
 *
 * This file fixes that.
 *
 *
 * Ok but why does it reload?
 *
 * 1. You tick a todo.
 * 2. Your browser tells the dev server about it. (dev server = the thing that's running in your terminal after `npx astro dev`)
 * 3. The dev server writes that tick into src/pages.wip/todo.md. Same thing for dark mode and the other switches, those go into src/pages.wip/settings.json
 * 4. But the dev server is also watching the files in your project. That's why your page updates by itself when you save some code.
 * 5. So it sees that todo.md changed. It has no idea that it was only a tick, it thinks you were coding.
 * 6. ==> it reloads every page that's open.
 *
 *
 * So how do we stop it?
 *
 * We write a plugin, which is just some extra code that we give to the dev server. Ours is wip_list, all the way down in this file.
 * Whenever a file changes, the dev server runs our on_file_change() first, and only then reloads. So we get to say "nah, don't reload".
 *
 * 1. First we check which file it was. If it's not one of our two files, we return undefined, and the dev server does whatever it normally does.
 * 2. If it is todo.md or settings.json, we send a message to all the open pages. We named it "wip:list". If you rename it, rename it in edit.ts and watch.ts too, or nobody hears it.
 * 3. Then we return [], an empty list. The dev server only updates what's in that list, and there's nothing in it, so no reload.
 *
 *
 * But then how does your friend see the tick?
 *
 * 1. That's what the "wip:list" message is for. Every open page gets it, but only /wip has code that waits for it.
 * 2. When /wip gets it, it asks the dev server for the page again, in the background.
 * 3. Then it takes only the list out of that and swaps the old one with it. You don't see any reload, the tick just shows up.
 *
 * If you want to see that code:
 *      src/pages.wip/edit.ts     runs on your PC, where you can tick stuff
 *      src/pages.wip/watch.ts    runs on your friend's phone, they can only look
 */


// ══════════════════════════════════════════════
// MARK: - Types & Consts

type T_Context = { environment: vite.DevEnvironment };      // what `this` is inside on_file_change()

const WIP_SAVED_FILES: RegExp = new RegExp('/src/pages[.]wip/(todo[.]md|settings[.]json)$');      // [.] ==> a real dot, $ ==> the path ends here
const WIP_LIST_EVENT:  string = 'wip:list';




// ══════════════════════════════════════════════
// MARK: - Vite plugin

function on_file_change(this: T_Context, change: vite.HotUpdateOptions): undefined | vite.EnvironmentModuleNode[]
{
    if (!WIP_SAVED_FILES.test(change.file)) {
        return undefined;                                   // not our file, the dev server does its usual thing
    }
    if (this.environment.name === 'client') {               // called for the browser and for the server, but only the browser has open pages
        this.environment.hot.send(WIP_LIST_EVENT, {});
    }
    return [];                                              // an empty list ==> nothing to update, so no reload
}

export const wip_list: vite.Plugin = {
    name: 'wip-list',
    enforce: 'pre',                                         // run before the other plugins
    hotUpdate: on_file_change,
};

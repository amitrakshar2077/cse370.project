

import { defineConfig } from 'astro/config';
import mdx              from '@astrojs/mdx';                // the notes on /wip are .mdx files
import node             from '@astrojs/node';               // runs the site as its own Node server

import { wip_list }     from './scripts/wip.loadProtect.ts';




// ══════════════════════════════════════════════
// MARK: - Astro config
// https://astro.build/config

export default defineConfig({
    output: 'server',                           // every page reads the database when it is asked for, so the server builds it
    adapter: node({ mode: 'standalone' }),
    integrations: [mdx()],

    server: {
        port: 4322,                             // dev and preview. 4321 is taken by the .astro.220 preview
        host: true,                             // not just localhost: phones on the same Wi-Fi and VS Code port forwarding too, e.g. http://192.168.31.175:4322
    },

    vite: {
        plugins: [wip_list],                    // stops /wip from reloading when it saves its list
        server: {
            allowedHosts: true,                 // Vite blocks unknown Host headers by default, this lets tunnel URLs in (VS Code dev tunnels etc.)
        },
    },
});

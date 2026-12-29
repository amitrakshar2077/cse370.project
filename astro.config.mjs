// @ts-check
import { defineConfig } from 'astro/config';

import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

// /wip saves its list in src/wip/todo.md and its look in src/wip/settings.json. The dev server would reload every open page for that,
// so it only tells them that the list changed, and /wip fetches it again by itself.
/** @type {import('vite').Plugin} */
const wipList = {
  name: 'wip-list',
  enforce: 'pre',
  hotUpdate({ file }) {
    if (!/\/src\/wip\/(todo\.md|settings\.json)$/.test(file)) return;
    if (this.environment.name === 'client') this.environment.hot.send('wip:list', {});
    return [];
  },
};

// https://astro.build/config
// Every page reads the database at request time, so the site renders on the server.
// Vercel sets VERCEL=1 while it builds: there the Vercel adapter is used; everywhere else
// (npm run dev, npm run build on this PC) the site stays a plain Node server.
export default defineConfig({
  output: 'server',
  adapter: process.env.VERCEL ? vercel() : node({ mode: 'standalone' }),

  server: {
    // 4321 is taken by the .astro.220 preview, so this project lives on 4322 (dev and preview)
    port: 4322,
    // Listen on all addresses (not just localhost) so a phone on the same Wi-Fi
    // or VS Code port forwarding can reach it, e.g. http://192.168.31.175:4322
    host: true,
  },
  vite: {
    plugins: [wipList],
    // Vite blocks unknown Host headers by default; allow tunnel URLs (VS Code dev tunnels etc.)
    server: { allowedHosts: true },
  },
});

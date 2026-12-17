// @ts-check
import { defineConfig } from 'astro/config';

import node from '@astrojs/node';

// https://astro.build/config
// Every page reads MySQL/MariaDB at request time, so the site renders on the server.
export default defineConfig({
  output: 'server',
  adapter: node({
    mode: 'standalone'
  })
});

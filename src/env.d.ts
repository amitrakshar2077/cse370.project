






/// <reference path="../.astro/types.d.ts" />
// ^ looks like a comment, but it's not! It's like #include, it pulls in the types that Astro makes for us. Keep it at the top.
// Why not a normal `import type`? Because then this file becomes a module, and App would only exist inside this file.
// Astro would never see it. That's why the import(...) is written right inside the type.





/*
 * ┌───────────────────────────────────────────────────────┐
 * │  TYPES: telling TypeScript about Astro.locals.actor   │
 * └───────────────────────────────────────────────────────┘
 *
 * A .d.ts file is like a .h file in C++. There's only types in here, nothing in it ever runs.
 *
 *
 * Ok so what is Astro.locals?
 *
 * 1. Say somebody opens /cart. Before that page runs, Astro runs src/middleware.ts.
 * 2. The middleware checks who is logged in, and puts that user into locals.actor.
 * 3. Then /cart runs, and it just reads Astro.locals.actor. So the pages don't have to check the login again and again.
 * 4. Every request gets its own locals. So your friend's request never sees your user in there.
 *
 *
 * Then why do we need this file?
 *
 * locals starts out empty, and Astro has no idea what we're gonna put in there. So TypeScript would complain about Astro.locals.actor.
 * Astro lets us fix that. It has an empty interface called App.Locals, and whatever we write in it here gets added to it.
 *
 * If you ever put something new into locals:
 *      src/middleware.ts    give it a value there
 *      src/env.d.ts         write its type here
 */


// ══════════════════════════════════════════════
// MARK: - Types

declare namespace App {                                         // the names App and Locals are from Astro, Fixed Values
    interface Locals {
        actor: null | import('./queries').DB_TActor;            // the user who is logged in, null ==> nobody is
    }
}



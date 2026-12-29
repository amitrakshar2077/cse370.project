/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  interface Locals {
    /** The logged-in user, or null. */
    actor: import('./lib/queries').Actor | null;
  }
}

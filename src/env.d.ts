/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  interface Locals {
    /** The user the visitor is acting as (demo cookie), or null. */
    actor: import('./lib/queries').Actor | null;
  }
}

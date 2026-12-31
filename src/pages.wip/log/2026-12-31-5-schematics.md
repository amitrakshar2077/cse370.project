---
title: Schematics of the parts
---
- A part's page has a “Schematic” section. 15 parts show a typical circuit, like a [blinking LED with the NE555](/component/9), and a list of what else it needs, with links to the parts we sell.
- 30 parts show their symbol. The site makes it from the kind of the part and its pins, so a chip that gets its pins gets a symbol too.
- New tables: SCHEMATIC has the circuit as a few lines of text, and SCHEMATIC_PART says which part of the shop is R1. How to write a circuit is at the top of `src/schematics/drawing.ts`.
- Older databases: run `db.init/ext.schema.tables.components.schematics.sql` once, then `db.init/data.components.schematics.sql`.

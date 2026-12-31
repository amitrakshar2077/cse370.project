import { G12_query }  from './.db';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SCHEMATICS:  typical circuits for a part             │
 * └───────────────────────────────────────────────────────┘
 *
 * SCHEMATIC has the circuit as text, src/schematics/drawing.ts explains it.
 * SCHEMATIC_PART says which part of the shop is R1, C1 and so on.
 */




// ══════════════════════════════════════════════
// MARK: - Schematics

export type DB_TSchematic = {
    schematic_id: number;
    title:        string;
    note:         null | string;
    drawing:      string;
};

export type DB_TSchematicPart = {
    schematic_id: number;
    ref:          string;                                   // 'R1'
    component_id: number;
    name:         string;
    price:        number;
};

export const SQL_SCHEMATICS: string = `
    SELECT schematic_id, title, note, drawing
    FROM schematic
    WHERE component_id = ?
    ORDER BY schematic_id
`;

/* The parts of all the circuits that this component has. */
export const SQL_SCHEMATIC_PARTS: string = `
    SELECT sp.schematic_id, sp.ref, co.component_id, co.name, co.price
    FROM schematic s
    JOIN schematic_part sp ON sp.schematic_id = s.schematic_id
    JOIN component co      ON co.component_id = sp.component_id
    WHERE s.component_id = ?
    ORDER BY sp.schematic_id, sp.ref
`;

export function G12_get_PartSchematics    (id: number): Promise<DB_TSchematic[]>      { return G12_query<DB_TSchematic>    (SQL_SCHEMATICS,      [id]); }
export function G12_get_PartSchematicParts(id: number): Promise<DB_TSchematicPart[]>  { return G12_query<DB_TSchematicPart>(SQL_SCHEMATIC_PARTS, [id]); }

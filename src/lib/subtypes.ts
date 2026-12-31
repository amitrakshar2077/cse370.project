






import type { DB_TKind }   from '../sql.queries';           // import "type" ==> only the declarations, nothing is loaded while the code runs

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SUBTYPES:  the six kinds of parts                    │
 * └───────────────────────────────────────────────────────┘
 *
 * Every part is exactly one of these kinds, and every kind has its own table with two columns of its own.
 *
 * This one list makes both the "add a part" form and the INSERT.
 * So only the table and column names in here can ever get into the SQL.
 */


// ══════════════════════════════════════════════
// MARK: - Types

export type SUBTYPE_TField = {
    name:  string;                                          // the column
    label: string;                                          // what the form calls it
    type:  'int' | 'number' | 'text';
    max:   number;                                          // text ==> the most letters,  int and number ==> the biggest value the column takes
};

export type SUBTYPE_TTable = {
    table:  string;
    fields: SUBTYPE_TField[];
};




// ══════════════════════════════════════════════
// MARK: - The list

export const SUBTYPES: Record<DB_TKind, SUBTYPE_TTable> = {
    Resistor: {
        table: 'resistor',
        fields: [
            { name: 'resistance',    label: 'Resistance (ohms)',  type: 'number', max: 9999999999 },
            { name: 'tolerance',     label: 'Tolerance (%)',      type: 'number', max: 99.99      },
        ],
    },
    Capacitor: {
        table: 'capacitor',
        fields: [
            { name: 'capacitance',   label: 'Capacitance (µF)',   type: 'number', max: 99999999   },
            { name: 'voltage',       label: 'Rated voltage (V)',  type: 'number', max: 99999      },
        ],
    },
    IC: {
        table: 'ic',
        fields: [
            { name: 'pin_count',     label: 'Pin count',          type: 'int',    max: 1000       },
            { name: 'ic_family',     label: 'IC family',          type: 'text',   max: 40         },
        ],
    },
    Microcontroller: {
        table: 'microcontroller',
        fields: [
            { name: 'architecture',  label: 'Architecture',       type: 'text',   max: 40         },
            { name: 'clock_mhz',     label: 'Clock (MHz)',        type: 'number', max: 99999      },
        ],
    },
    Sensor: {
        table: 'sensor',
        fields: [
            { name: 'sensor_type',   label: 'What it senses',     type: 'text',   max: 60         },
            { name: 'op_voltage',    label: 'Operating voltage',  type: 'text',   max: 20         },
        ],
    },
    Module: {
        table: 'module',
        fields: [
            { name: 'interface',     label: 'Interface',          type: 'text',   max: 40         },
            { name: 'input_voltage', label: 'Input voltage',      type: 'text',   max: 20         },
        ],
    },
};

export const KINDS: DB_TKind[] = Object.keys(SUBTYPES) as DB_TKind[];

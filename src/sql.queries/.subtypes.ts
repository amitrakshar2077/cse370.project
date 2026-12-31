






import type { DB_TKind }   from './parts';                  // import "type" ==> only the declarations, nothing is loaded while the code runs

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  SUBTYPES:  the six kinds of parts                    │
 * └───────────────────────────────────────────────────────┘
 *
 * Every part is exactly one of these kinds, and every kind has its own table with two columns of its own.
 *
 * This one list makes the "add a part" form, the INSERT, and the filters on the search page.
 * So only the table and column names in here can ever get into the SQL.
 */


// ══════════════════════════════════════════════
// MARK: - Types

/* What picking 25 in a filter means:  is ==> exactly 25,  min ==> 25 or more,  max ==> 25 or less */
export type SUBTYPE_THow = 'is' | 'min' | 'max';

export type SUBTYPE_TField = {
    name:  string;                                          // the column
    label: string;                                          // what the form calls it
    type:  'int' | 'number' | 'text';
    max:   number;                                          // text ==> the most letters,  int and number ==> the biggest value the column takes
    how:   SUBTYPE_THow;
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
            { name: 'resistance',    label: 'Resistance (ohms)',  type: 'number', max: 9999999999,  how: 'is'  },
            { name: 'tolerance',     label: 'Tolerance (%)',      type: 'number', max: 99.99,       how: 'max' },     // ±1% is better than ±5%
        ],
    },
    Capacitor: {
        table: 'capacitor',
        fields: [
            { name: 'capacitance',   label: 'Capacitance (µF)',   type: 'number', max: 99999999,    how: 'is'  },
            { name: 'voltage',       label: 'Rated voltage (V)',  type: 'number', max: 99999,       how: 'min' },     // 50 V also works in a 25 V circuit
        ],
    },
    IC: {
        table: 'ic',
        fields: [
            { name: 'pin_count',     label: 'Pin count',          type: 'int',    max: 1000,        how: 'is'  },
            { name: 'ic_family',     label: 'IC family',          type: 'text',   max: 40,          how: 'is'  },
        ],
    },
    Microcontroller: {
        table: 'microcontroller',
        fields: [
            { name: 'architecture',  label: 'Architecture',       type: 'text',   max: 40,          how: 'is'  },
            { name: 'clock_mhz',     label: 'Clock (MHz)',        type: 'number', max: 99999,       how: 'min' },
        ],
    },
    Sensor: {
        table: 'sensor',
        fields: [
            { name: 'sensor_type',   label: 'What it senses',     type: 'text',   max: 60,          how: 'is'  },
            { name: 'op_voltage',    label: 'Operating voltage',  type: 'text',   max: 20,          how: 'is'  },
        ],
    },
    Module: {
        table: 'module',
        fields: [
            { name: 'interface',     label: 'Interface',          type: 'text',   max: 40,          how: 'is'  },
            { name: 'input_voltage', label: 'Input voltage',      type: 'text',   max: 20,          how: 'is'  },
        ],
    },
};

export const KINDS: DB_TKind[] = Object.keys(SUBTYPES) as DB_TKind[];

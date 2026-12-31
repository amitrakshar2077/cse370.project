// The six COMPONENT subtypes and their own columns. One list drives both the "add a part"
// form and the INSERT, so only these table and column names can ever reach the SQL.
import type { DB_TKind } from '../queries';

export interface SubField {
  name: string;
  label: string;
  type: 'int' | 'number' | 'text';
  /** text: longest allowed length; int and number: largest allowed value (the column's range) */
  max: number;
}

export const SUBTYPES: Record<DB_TKind, { table: string; fields: SubField[] }> = {
  Resistor: {
    table: 'resistor',
    fields: [
      { name: 'resistance', label: 'Resistance (ohms)', type: 'number', max: 9999999999 },
      { name: 'tolerance', label: 'Tolerance (%)', type: 'number', max: 99.99 },
    ],
  },
  Capacitor: {
    table: 'capacitor',
    fields: [
      { name: 'capacitance', label: 'Capacitance (µF)', type: 'number', max: 99999999 },
      { name: 'voltage', label: 'Rated voltage (V)', type: 'number', max: 99999 },
    ],
  },
  IC: {
    table: 'ic',
    fields: [
      { name: 'pin_count', label: 'Pin count', type: 'int', max: 1000 },
      { name: 'ic_family', label: 'IC family', type: 'text', max: 40 },
    ],
  },
  Microcontroller: {
    table: 'microcontroller',
    fields: [
      { name: 'architecture', label: 'Architecture', type: 'text', max: 40 },
      { name: 'clock_mhz', label: 'Clock (MHz)', type: 'number', max: 99999 },
    ],
  },
  Sensor: {
    table: 'sensor',
    fields: [
      { name: 'sensor_type', label: 'What it senses', type: 'text', max: 60 },
      { name: 'op_voltage', label: 'Operating voltage', type: 'text', max: 20 },
    ],
  },
  Module: {
    table: 'module',
    fields: [
      { name: 'interface', label: 'Interface', type: 'text', max: 40 },
      { name: 'input_voltage', label: 'Input voltage', type: 'text', max: 20 },
    ],
  },
};

export const KINDS = Object.keys(SUBTYPES) as DB_TKind[];

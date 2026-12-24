import { indonesianCollator } from '../shared/format';
import { PEOPLE_OPTIONS } from './config';

const commonFields = [
  { key: 'jenis_kelamin', label: 'Jenis kelamin', values: () => PEOPLE_OPTIONS.genderOptions },
  { key: 'pendidikan_terakhir', label: 'Pendidikan terakhir', values: () => PEOPLE_OPTIONS.educationOptions },
  {
    key: 'active',
    label: 'Status',
    values: () => [
      { value: 'true', label: 'Aktif' },
      { value: 'false', label: 'Tidak aktif' },
    ],
  },
  { key: 'tanggal_mulai', label: 'Tanggal mulai bekerja', type: 'date' },
];

export function peopleFilterFields(role, all = []) {
  const roleFields =
    role === 'pengajar'
      ? [
          { key: 'kode_pengajar', label: 'Kode pengajar', values: rows => [...new Set(rows.map(person => person.kode_pengajar).filter(Boolean))].sort(indonesianCollator.compare) },
          { key: 'mata_pelajaran', label: 'Mata pelajaran', values: rows => [...new Set(rows.flatMap(person => person.mata_pelajaran || []))].sort(indonesianCollator.compare) },
        ]
      : [
          { key: 'posisi', label: 'Posisi / jabatan', values: rows => [...new Set(rows.map(person => person.posisi).filter(Boolean))].sort(indonesianCollator.compare) },
          { key: 'unit_kerja', label: 'Unit kerja', values: rows => [...new Set(rows.map(person => person.unit_kerja).filter(Boolean))].sort(indonesianCollator.compare) },
        ];
  return [...commonFields, ...roleFields].map(field => ({ ...field, options: field.values?.(all) || [] }));
}

export function emptyPeopleFilters(fields) {
  return Object.fromEntries(fields.map(field => [field.key, field.type === 'date' ? { from: '', to: '' } : []]));
}

export function peopleFilterCount(fields, filters) {
  return fields.filter(field => {
    const selected = filters[field.key];
    return field.type === 'date' ? !!(selected?.from || selected?.to) : !!selected?.length;
  }).length;
}

export function passesPeopleFilters(person, fields, filters) {
  return fields.every(field => {
    const selected = filters[field.key] || (field.type === 'date' ? { from: '', to: '' } : []);
    if (field.type === 'date') {
      const date = String(person[field.key] || '').slice(0, 10);
      return (
        (!selected.from && !selected.to) ||
        (!!date && (!selected.from || date >= selected.from) && (!selected.to || date <= selected.to))
      );
    }
    return !selected.length || selected.some(value => String(person[field.key] ?? '') === value);
  });
}

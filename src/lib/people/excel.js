import { getPhoneNumberDigits } from '../shared/format';
import { loadXLSX } from '../shared/xlsx';
import { showToast } from '../shared/feedback';
import { PEOPLE_CONFIG, PEOPLE_OPTIONS, TEACHER_SUBJECTS } from './config';

const headerKey = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cellText = value => (value == null ? '' : String(value).trim());
const normalizedKey = value => cellText(value).toLowerCase().replace(/\s+/g, '');

function dateValue(XLSX, raw) {
  const toIso = (year, month, day) => {
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  if (typeof raw === 'number') {
    const parsed = raw > 0 && raw < 2958466 && XLSX.SSF.parse_date_code(raw);
    return parsed ? toIso(parsed.y, parsed.m, parsed.d) : '';
  }
  const value = cellText(raw);
  let match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return toIso(+match[1], +match[2], +match[3]);
  match = value.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
  if (match) return toIso(+match[3], +match[2], +match[1]);
  return '';
}

function parseValue(XLSX, field, raw, warnings) {
  const value = cellText(raw);
  if (!value) return undefined;
  if (field.type === 'active') {
    if (/^(aktif|active|ya|yes|true|1)$/i.test(value)) return true;
    if (/^(nonaktif|tidak aktif|inactive|no|false|0)$/i.test(value)) return false;
    warnings.push(`Status "${value}" tidak dikenali — dikosongkan`);
    return undefined;
  }
  if (field.type === 'list') return value.split(/[;,|]/).map(item => item.trim()).filter(Boolean);
  if (field.key === 'tanggal_lahir' || field.key === 'tanggal_mulai') {
    const date = dateValue(XLSX, raw);
    if (!date) warnings.push(`${field.label} "${value}" tidak valid — dikosongkan`);
    return date || undefined;
  }
  if (field.key === 'email') {
    const email = value.toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return email;
    warnings.push(`Email "${value}" tidak valid — dikosongkan`);
    return undefined;
  }
  if (field.key === 'nomor_ponsel') {
    let phone = getPhoneNumberDigits(typeof raw === 'number' ? String(Math.trunc(raw)) : value);
    if (phone && !phone.startsWith('0')) phone = `0${phone}`;
    if (/^08\d{8,11}$/.test(phone)) return phone;
    warnings.push(`Nomor ponsel "${value}" tidak valid — dikosongkan`);
    return undefined;
  }
  if (field.key === 'jenis_kelamin') {
    const gender = PEOPLE_OPTIONS.genderOptions.find(option => option.toLowerCase() === value.toLowerCase());
    if (!gender) warnings.push(`Jenis kelamin "${value}" tidak dikenali — dikosongkan`);
    return gender;
  }
  if (field.key === 'pendidikan_terakhir') {
    const education = PEOPLE_OPTIONS.educationOptions.find(option => option.toLowerCase() === value.toLowerCase());
    if (!education) warnings.push(`Pendidikan "${value}" tidak dikenali — dikosongkan`);
    return education;
  }
  return value;
}

export async function exportPeopleXlsx(rows, role) {
  if (!rows.length) return showToast('Tidak ada data untuk diunduh', 'err');
  const config = PEOPLE_CONFIG[role];
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const data = rows.map(person =>
    Object.fromEntries(
      config.columns.map(column => {
        const value = column.format ? column.format(person[column.key]) : person[column.key];
        return [column.label, column.key === 'active' ? (person.active ? 'Aktif' : 'Tidak aktif') : (value ?? '')];
      }),
    ),
  );
  const sheet = XLSX.utils.json_to_sheet(data);
  sheet['!cols'] = config.columns.map(() => ({ wch: 22 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, config.sheetName);
  XLSX.writeFile(workbook, `data-${config.fileName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  showToast(`${data.length} data ${config.title.toLowerCase()} diunduh`);
}

export async function downloadPeopleTemplate(role) {
  const config = PEOPLE_CONFIG[role];
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const workbook = XLSX.utils.book_new();
  const data = XLSX.utils.aoa_to_sheet([config.fields.map(field => field.label)]);
  data['!cols'] = config.fields.map(() => ({ wch: 22 }));
  const instructions = XLSX.utils.aoa_to_sheet([
    ['Petunjuk impor'],
    [`Isi data di sheet "${config.sheetName}" mulai baris 2. Kolom Nama lengkap wajib diisi.`],
    ['Baris dengan NIK / nomor identitas atau email yang sudah ada akan memperbarui data yang cocok. Kolom kosong tidak menghapus data lama.'],
    [`Status: Aktif atau Tidak aktif. Jenis kelamin: ${PEOPLE_OPTIONS.genderOptions.join(' / ')}.`],
    [`Pendidikan terakhir: ${PEOPLE_OPTIONS.educationOptions.join(', ')}.`],
    ['Tanggal dapat diisi sebagai YYYY-MM-DD atau tanggal Excel.'],
    ...(role === 'pengajar'
      ? [`Mata pelajaran: ${TEACHER_SUBJECTS.join(', ')}. Pisahkan pilihan dengan koma, titik koma, atau garis vertikal.`]
      : []),
  ]);
  instructions['!cols'] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(workbook, data, config.sheetName);
  XLSX.utils.book_append_sheet(workbook, instructions, 'Petunjuk');
  XLSX.writeFile(workbook, `template-impor-${config.fileName}.xlsx`);
}

export function parsePeopleSheet(XLSX, workbook, role) {
  const config = PEOPLE_CONFIG[role];
  const fields = config.fields;
  const aliases = new Map(fields.flatMap(field => [field.key, ...field.aliases].map(alias => [headerKey(alias), field.key])));
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '', blankrows: false });
  const headerRow = grid.findIndex(row => row.some(value => aliases.has(headerKey(value))));
  if (headerRow < 0) return null;

  const columns = grid[headerRow].map(value => aliases.get(headerKey(value)) || null);
  if (!columns.includes('nama')) return { noName: true };
  const ignored = grid[headerRow].filter((value, index) => cellText(value) && !columns[index]).map(cellText);
  const items = [];
  grid.slice(headerRow + 1).forEach((row, index) => {
    const values = {};
    columns.forEach((key, columnIndex) => {
      if (key && values[key] === undefined) values[key] = row[columnIndex] ?? '';
    });
    if (!Object.values(values).some(value => cellText(value))) return;
    const warnings = [];
    const record = {};
    fields.forEach(field => {
      const parsed = parseValue(XLSX, field, values[field.key], warnings);
      if (parsed !== undefined) record[field.key] = parsed;
    });
    items.push({ rowNo: headerRow + index + 2, record, warnings });
  });
  return { items, ignored };
}

export function makePeoplePlan({ items, ignored }, existingPeople) {
  const identities = new Map();
  const emails = new Map();
  const addMatch = (map, key, person) => {
    if (!map.has(key)) map.set(key, person);
    else if (map.get(key)?.id !== person.id) map.set(key, null);
  };
  existingPeople.forEach(person => {
    if (person.nomor_identitas) addMatch(identities, normalizedKey(person.nomor_identitas), person);
    if (person.email) addMatch(emails, normalizedKey(person.email), person);
  });

  const seen = new Set();
  const planned = [];
  const skipped = [];
  items.forEach(item => {
    const { record, rowNo } = item;
    if (!record.nama) {
      skipped.push(`Baris ${rowNo}: nama lengkap kosong — dilewati`);
      return;
    }
    const identity = normalizedKey(record.nomor_identitas);
    const email = normalizedKey(record.email);
    if ((identity && identities.has(identity) && !identities.get(identity)) || (email && emails.has(email) && !emails.get(email))) {
      skipped.push(`Baris ${rowNo}: NIK atau email sudah dipakai oleh beberapa data — dilewati`);
      return;
    }
    const identityMatch = identity ? identities.get(identity) : null;
    const emailMatch = email ? emails.get(email) : null;
    if (identityMatch && emailMatch && identityMatch.id !== emailMatch.id) {
      skipped.push(`Baris ${rowNo}: NIK dan email cocok dengan dua data berbeda — dilewati`);
      return;
    }
    const match = identityMatch || emailMatch || null;
    const uniqueKey = identity ? `identity:${identity}` : email ? `email:${email}` : '';
    if (uniqueKey && seen.has(uniqueKey)) {
      skipped.push(`Baris ${rowNo}: identitas atau email duplikat di file — dilewati`);
      return;
    }
    if (match && seen.has(`id:${match.id}`)) {
      skipped.push(`Baris ${rowNo}: data orang yang sama muncul lebih dari sekali — dilewati`);
      return;
    }
    if (uniqueKey) seen.add(uniqueKey);
    if (match) seen.add(`id:${match.id}`);
    planned.push({ ...item, existing: match });
  });
  return { items: planned, skipped, ignored };
}

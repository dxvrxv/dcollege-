/* Student Excel export and import. Load SheetJS only when an Excel action is requested,
   keeping it out of the initial bundles for other pages. */
import { GRADE_LEVELS } from '../shared/constants';
import { getPhoneNumberDigits, formatDate, getStudentGradeLevel, normalizeSearchText, parseNumericAmount, ensurePhoneNumberLeadingZero } from '../shared/format';
import { STUDENT_FEE_CATEGORIES, STUDENT_OPTIONS, STUDENT_TEXT_FIELDS, STUDENT_EXCEL_COLUMNS } from './config';
import { normalizeInstagramHandle, getStudentTestPlans, formatAdmissionTestPlan } from './helpers';
import { loadXLSX } from '../shared/xlsx';
import { showToast } from '../shared/feedback';

/* ---------- Export ---------- */
export async function exportStudentRowsToXlsx(rows) {
  if (!rows.length) return showToast('Tidak ada data untuk diunduh', 'err');
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const data = rows.map(studentRecord => {
    const exportRow = {};
    const feeDetails = studentRecord.rincian_biaya || {};
    STUDENT_EXCEL_COLUMNS.forEach(([fieldName, columnLabel]) => {
      exportRow[columnLabel] = fieldName.startsWith('nomor_ponsel')
        ? ensurePhoneNumberLeadingZero(studentRecord[fieldName])
        : (studentRecord[fieldName] ?? '');
    });
    exportRow['Tingkat kelas'] = getStudentGradeLevel(studentRecord);
    exportRow['Nama kelas'] = studentRecord.nama_kelas ?? '';
    exportRow['Sudah mendapatkan fasilitas'] = studentRecord.sudah_fasilitas ? 'Ya' : 'Tidak';
    exportRow['Rencana tes'] = getStudentTestPlans(studentRecord).map(formatAdmissionTestPlan).join(' | ');
    STUDENT_FEE_CATEGORIES.forEach(([feeCategory, feeLabel]) => {
      exportRow['Biaya ' + feeLabel.toLowerCase()] = feeDetails[feeCategory]?.jumlah ?? 0;
    });
    exportRow['Total biaya'] = feeDetails.total ?? 0;
    exportRow['Tanggal pendaftaran'] = formatDate(studentRecord.tanggal_pendaftaran, true);
    return exportRow;
  });
  const sheet = XLSX.utils.json_to_sheet(data);
  const book = XLSX.utils.book_new();
  sheet['!cols'] = Object.keys(data[0]).map(() => ({ wch: 20 }));
  XLSX.utils.book_append_sheet(book, sheet, 'Data Pelajar');
  XLSX.writeFile(book, `data-pelajar-${new Date().toISOString().slice(0, 10)}.xlsx`);
  showToast(`${data.length} data diunduh`);
}

export async function downloadStudentImportTemplate() {
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const headers = [...STUDENT_EXCEL_COLUMNS.map(column => column[1]), 'Tingkat kelas', 'Nama kelas', 'Sudah mendapatkan fasilitas', 'Biaya pendaftaran', 'Biaya bimbel', 'Biaya jasmani', 'Biaya lainnya', 'Tanggal pendaftaran'];
  const data = XLSX.utils.aoa_to_sheet([headers]);
  const help = XLSX.utils.aoa_to_sheet([
    ['Petunjuk impor'],
    ['Isi data di sheet "Data Pelajar" mulai baris 2. Hanya "Nama lengkap" yang wajib.'],
    ['No. registrasi yang sudah ada di sistem → datanya diperbarui (kolom kosong tidak menghapus data).'],
    [`Tingkat kelas: ${GRADE_LEVELS.join(', ')}`],
    ['Jenis kelamin: Laki-laki / Perempuan. Sudah mendapatkan fasilitas: Ya / Tidak.'],
    ['Tanggal: 2026-12-31, 31/12/2026, atau format tanggal Excel. Tanggal pendaftaran boleh memakai jam: 2026-12-31 14:30.'],
    ['Nomor ponsel: 0812-3456-7890 (awalan 62 otomatis menjadi 0).'],
    [`Program: ${STUDENT_OPTIONS.programOptions.join(', ')}. Nama lain disimpan sebagai LAINNYA.`],
  ]);
  const book = XLSX.utils.book_new();
  data['!cols'] = headers.map(() => ({ wch: 20 }));
  help['!cols'] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(book, data, 'Data Pelajar');
  XLSX.utils.book_append_sheet(book, help, 'Petunjuk');
  XLSX.writeFile(book, 'template-impor-pelajar.xlsx');
}

/* ---------- Import ---------- */

/* Normalized spreadsheet headers map to database fields. Add aliases here to accept new headers. */
const STUDENT_IMPORT_HEADER_ALIASES = {
  no_registrasi: ['noregistrasi', 'noreg', 'nomorregistrasi', 'nomorreg', 'registrasi'],
  nama_lengkap: ['namalengkap', 'nama', 'namasiswa'],
  nama_panggilan: ['namapanggilan', 'panggilan'],
  jenis_kelamin: ['jeniskelamin', 'jk', 'gender'],
  agama: ['agama'],
  tempat_lahir: ['tempatlahir'],
  tanggal_lahir: ['tanggallahir', 'tgllahir'],
  tinggi_badan: ['tinggicm', 'tinggi', 'tinggibadan', 'tb'],
  berat_badan: ['beratkg', 'berat', 'beratbadan', 'bb'],
  asal_sekolah: ['asalsekolah', 'sekolah'],
  nomor_ponsel: ['nomorponselsiswa', 'nohpsiswa', 'nomorponsel', 'nohp', 'nomorhp', 'hp'],
  instagram: ['instagram', 'ig'],
  alamat_siswa: ['alamatsiswa', 'alamat'],
  rekomendasi: ['rekomendasi'],
  nama_ayah: ['namaayah'], pekerjaan_ayah: ['pekerjaanayah'], nomor_ponsel_ayah: ['nohpayah', 'nomorponselayah', 'hpayah'], pendidikan_terakhir_ayah: ['pendidikanayah', 'pendidikanterakhirayah'],
  nama_ibu: ['namaibu'], pekerjaan_ibu: ['pekerjaanibu'], nomor_ponsel_ibu: ['nohpibu', 'nomorponselibu', 'hpibu'], pendidikan_terakhir_ibu: ['pendidikanibu', 'pendidikanterakhiribu'],
  alamat_orangtua: ['alamatorangtua', 'alamatortu'],
  pilihan_program_bimbel: ['program', 'pilihanprogram', 'programbimbel'],
  keterangan_program_bimbel: ['keteranganprogram', 'keteranganprogramfasilitas'],
  tingkat_kelas: ['tingkatkelas', 'tingkat', 'kelas'],
  nama_kelas: ['namakelas'],
  sudah_fasilitas: ['sudahmendapatkanfasilitas', 'sudahfasilitas', 'fasilitas'],
  tanggal_pendaftaran: ['tanggalpendaftaran', 'tglpendaftaran', 'terdaftar'],
  biaya_pendaftaran: ['biayapendaftaran'], biaya_bimbel: ['biayabimbel'], biaya_jasmani: ['biayajasmani'], biaya_lainnya: ['biayalainnya'],
};
const STUDENT_IMPORT_TEXT_FIELDS = ['no_registrasi', 'nama_lengkap', 'nama_panggilan', 'tempat_lahir', 'alamat_siswa', 'asal_sekolah', 'rekomendasi', 'nama_ayah', 'pekerjaan_ayah', 'nama_ibu', 'pekerjaan_ibu', 'alamat_orangtua', 'keterangan_program_bimbel', 'nama_kelas'];
const normalizeSpreadsheetHeader = header => String(header ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const STUDENT_IMPORT_FIELD_BY_HEADER = Object.fromEntries(Object.entries(STUDENT_IMPORT_HEADER_ALIASES).flatMap(([fieldName, aliases]) => aliases.map(alias => [alias, fieldName])));

const getTrimmedCellText = cellValue => (cellValue == null ? '' : String(cellValue).trim());
const findCaseInsensitiveOption = (options, selectedValue) => options.find(option => option.toLowerCase() === selectedValue.toLowerCase());
const padTwoDigits = number => String(number).padStart(2, '0');
const MONTH_NUMBERS_BY_ABBREVIATION = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const createValidatedDateParts = (year, month, day, timeParts) => {
  const parsedDate = new Date(year, month - 1, day);
  return parsedDate.getFullYear() === year && parsedDate.getMonth() === month - 1 && parsedDate.getDate() === day && timeParts.H < 24 && timeParts.M < 60
    ? { y: year, m: month, d: day, H: timeParts.H, M: timeParts.M }
    : null;
};

/* Parse Excel serials, ISO dates, localized dates, and optional times into date parts. */
function parseSpreadsheetDate(XLSX, rawValue) {
  if (rawValue == null || rawValue === '') return null;
  if (typeof rawValue === 'number') {
    const parsedDate = rawValue > 0 && rawValue < 2958466 && XLSX.SSF.parse_date_code(rawValue);
    return parsedDate ? createValidatedDateParts(parsedDate.y, parsedDate.m, parsedDate.d, { H: parsedDate.H, M: parsedDate.M }) : null;
  }
  const normalizedDateText = String(rawValue).trim().toLowerCase();
  const timeMatch = normalizedDateText.match(/(\d{1,2})[.:](\d{2})(?:[.:]\d{2})?\s*$/);
  const timeParts = timeMatch ? { H: +timeMatch[1], M: +timeMatch[2] } : { H: 0, M: 0 };
  let dateMatch;
  if ((dateMatch = normalizedDateText.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return createValidatedDateParts(+dateMatch[1], +dateMatch[2], +dateMatch[3], timeParts);
  if ((dateMatch = normalizedDateText.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) return createValidatedDateParts(+dateMatch[3] < 100 ? 2000 + +dateMatch[3] : +dateMatch[3], +dateMatch[2], +dateMatch[1], timeParts);
  if ((dateMatch = normalizedDateText.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/))) {
    return MONTH_NUMBERS_BY_ABBREVIATION[dateMatch[2]] ? createValidatedDateParts(+dateMatch[3], MONTH_NUMBERS_BY_ABBREVIATION[dateMatch[2]], +dateMatch[1], timeParts) : null;
  }
  return null;
}

/* Normalize values such as "10 sma", "10SMA", or "alumni" to a configured grade level. */
function getGradeLevelFromSpreadsheetValue(rawGradeLevel) {
  const normalizedGradeLevel = normalizeSearchText(rawGradeLevel);
  const numericGradeLevel = parseInt(normalizedGradeLevel);
  const compactGradeLevel = normalizedGradeLevel.replace(/\s/g, '');
  if (!normalizedGradeLevel) return '';
  return GRADE_LEVELS.find(gradeLevel => gradeLevel === normalizedGradeLevel) ||
    GRADE_LEVELS.find(gradeLevel => gradeLevel.replace(/\s/g, '') === compactGradeLevel) ||
    (numericGradeLevel
      ? GRADE_LEVELS.find(gradeLevel => gradeLevel === `${numericGradeLevel} ${numericGradeLevel <= 6 ? 'SD' : numericGradeLevel <= 9 ? 'SMP' : 'SMA'}`)
      : '') ||
    '';
}

/* Parse one row, preserving only populated fields so blank cells never overwrite saved data. */
function parseStudentRow(XLSX, rowData) {
  const warnings = [];
  const record = {};
  const feeAmounts = {};
  const getCellValue = fieldName => getTrimmedCellText(rowData[fieldName]);
  for (const fieldName of STUDENT_IMPORT_TEXT_FIELDS) if (getCellValue(fieldName)) record[fieldName] = getCellValue(fieldName);

  const genderText = getCellValue('jenis_kelamin').toLowerCase();
  if (genderText) {
    const normalizedGender = /^(l|laki|pria|m)/.test(genderText) ? STUDENT_OPTIONS.genderOptions[0] : /^(p|perem|wanita|f)/.test(genderText) ? STUDENT_OPTIONS.genderOptions[1] : '';
    normalizedGender ? (record.jenis_kelamin = normalizedGender) : warnings.push(`Jenis kelamin "${getCellValue('jenis_kelamin')}" tidak dikenali — dikosongkan`);
  }
  if (getCellValue('agama')) {
    const religionText = getCellValue('agama');
    const normalizedReligionText = religionText.toLowerCase();
    record.agama = findCaseInsensitiveOption(STUDENT_OPTIONS.religionOptions, religionText) || (/^(kristen|protestan)/.test(normalizedReligionText) ? 'Kristen Protestan' : /^bud/.test(normalizedReligionText) ? 'Buddha' : /^(kong|khong)/.test(normalizedReligionText) ? 'Konghucu' : religionText);
  }
  for (const parentRole of ['ayah', 'ibu']) {
    const educationLevel = getCellValue(`pendidikan_terakhir_${parentRole}`);
    if (educationLevel) record[`pendidikan_terakhir_${parentRole}`] = findCaseInsensitiveOption(STUDENT_OPTIONS.educationOptions, educationLevel) || educationLevel.toUpperCase();
  }

  for (const fieldName of ['tinggi_badan', 'berat_badan']) {
    const rawValue = getCellValue(fieldName);
    if (!rawValue) continue;
    const numericValue = parseFloat(rawValue.replace(',', '.'));
    numericValue > 0 ? (record[fieldName] = numericValue) : warnings.push(`${fieldName === 'tinggi_badan' ? 'Tinggi' : 'Berat'} "${rawValue}" tidak valid — dikosongkan`);
  }
  for (const fieldName of ['tanggal_lahir', 'tanggal_pendaftaran']) {
    const rawValue = rowData[fieldName];
    if (rawValue == null || rawValue === '') continue;
    const dateParts = parseSpreadsheetDate(XLSX, rawValue);
    if (!dateParts) {
      warnings.push(`${fieldName === 'tanggal_lahir' ? 'Tanggal lahir' : 'Tanggal pendaftaran'} "${getTrimmedCellText(rawValue)}" tidak dikenali — dikosongkan`);
      continue;
    }
    record[fieldName] = `${dateParts.y}-${padTwoDigits(dateParts.m)}-${padTwoDigits(dateParts.d)}` + (fieldName === 'tanggal_pendaftaran' ? `T${padTwoDigits(dateParts.H)}:${padTwoDigits(dateParts.M)}` : '');
  }
  const parsePhoneField = (fieldName, displayLabel) => {
    const rawValue = getCellValue(fieldName);
    if (!rawValue) return;
    let phoneDigits = getPhoneNumberDigits(rawValue);
    if (phoneDigits && !phoneDigits.startsWith('0')) phoneDigits = '0' + phoneDigits;
    /^08\d{8,11}$/.test(phoneDigits)
      ? (record[fieldName] = fieldName === 'nomor_ponsel' ? +phoneDigits : phoneDigits)
      : warnings.push(`${displayLabel} "${rawValue}" tidak valid — dikosongkan`);
  };
  parsePhoneField('nomor_ponsel', 'Ponsel pelajar');
  parsePhoneField('nomor_ponsel_ayah', 'Ponsel ayah');
  parsePhoneField('nomor_ponsel_ibu', 'Ponsel ibu');
  if (getCellValue('instagram')) {
    try {
      const instagramHandle = normalizeInstagramHandle(getCellValue('instagram'));
      if (instagramHandle) record.instagram = instagramHandle;
    } catch {
      warnings.push(`Instagram "${getCellValue('instagram')}" tidak valid — dikosongkan`);
    }
  }

  if (getCellValue('tingkat_kelas')) {
    const gradeLevel = getGradeLevelFromSpreadsheetValue(getCellValue('tingkat_kelas'));
    gradeLevel
      ? ((record.tingkat_kelas = parseInt(gradeLevel) || null), (record.tingkat_kelas_label = gradeLevel))
      : warnings.push(`Tingkat kelas "${getCellValue('tingkat_kelas')}" tidak dikenali (pakai: ${GRADE_LEVELS.join(', ')}) — dikosongkan`);
  }
  if (getCellValue('pilihan_program_bimbel')) {
    const selectedProgram = getCellValue('pilihan_program_bimbel');
    record.pilihan_program_bimbel = findCaseInsensitiveOption(STUDENT_OPTIONS.programOptions, selectedProgram) || (/^lainnya:/i.test(selectedProgram) ? selectedProgram : `LAINNYA: ${selectedProgram}`);
  }
  if (getCellValue('sudah_fasilitas')) record.sudah_fasilitas = /^(ya|y|yes|true|1|sudah|v|✓|✔)/i.test(getCellValue('sudah_fasilitas'));
  for (const [feeCategory] of STUDENT_FEE_CATEGORIES) {
    const rawValue = rowData['biaya_' + feeCategory];
    if (rawValue != null && rawValue !== '') feeAmounts[feeCategory] = typeof rawValue === 'number' ? Math.round(rawValue) : parseNumericAmount(rawValue);
  }
  return { record, feeAmounts, warnings };
}

/* Parse a workbook into imported rows, ignored headers, or a validation status. */
export function parseStudentWorksheet(XLSX, wb) {
  const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: false });
  const headerRowIndex = grid.findIndex(row => row.some(cellValue => STUDENT_IMPORT_FIELD_BY_HEADER[normalizeSpreadsheetHeader(cellValue)]));
  if (headerRowIndex < 0) return null;
  const columnFieldNames = grid[headerRowIndex].map(cellValue => STUDENT_IMPORT_FIELD_BY_HEADER[normalizeSpreadsheetHeader(cellValue)] || null);
  if (!columnFieldNames.includes('nama_lengkap')) return { noName: true };
  const ignored = grid[headerRowIndex]
    .filter((headerValue, columnIndex) => getTrimmedCellText(headerValue) && !columnFieldNames[columnIndex])
    .map(getTrimmedCellText);
  const rows = [];
  grid.slice(headerRowIndex + 1).forEach((rowValues, rowIndex) => {
    const rowData = {};
    columnFieldNames.forEach((fieldName, columnIndex) => {
      if (fieldName && rowData[fieldName] === undefined) rowData[fieldName] = rowValues[columnIndex] ?? '';
    });
    if (Object.values(rowData).some(cellValue => getTrimmedCellText(cellValue))) {
      rows.push({ rowNo: headerRowIndex + rowIndex + 2, ...parseStudentRow(XLSX, rowData) });
    }
  });
  return { rows, ignored };
}

/* Match imported rows to existing student records by registration number. */
export function createStudentImportPlan({ rows, ignored }, existingStudents) {
  const studentsByRegistrationNumber = new Map(
    existingStudents
      .filter(student => getTrimmedCellText(student.no_registrasi))
      .map(student => [normalizeSearchText(student.no_registrasi), student]),
  );
  const seenRegistrationNumbers = new Set();
  const items = [];
  const skipped = [];
  for (const importedRow of rows) {
    const registrationNumber = importedRow.record.no_registrasi ? normalizeSearchText(importedRow.record.no_registrasi) : '';
    if (!importedRow.record.nama_lengkap) {
      skipped.push(`Baris ${importedRow.rowNo}: nama lengkap kosong — dilewati`);
      continue;
    }
    if (registrationNumber && seenRegistrationNumbers.has(registrationNumber)) {
      skipped.push(`Baris ${importedRow.rowNo}: No. Registrasi ${importedRow.record.no_registrasi} dobel di file — dilewati`);
      continue;
    }
    if (registrationNumber) seenRegistrationNumbers.add(registrationNumber);
    items.push({
      ...importedRow,
      existing: registrationNumber ? studentsByRegistrationNumber.get(registrationNumber) || null : null,
    });
  }
  return { items, skipped, ignored };
}

export const createBlankStudentRecord = () => ({
  ...Object.fromEntries(STUDENT_TEXT_FIELDS.map(fieldName => [fieldName, ''])),
  nomor_ponsel: null,
  nomor_ponsel_ayah: null,
  nomor_ponsel_ibu: null,
  instagram: null,
  tingkat_kelas: null,
  tingkat_kelas_label: '',
  pilihan_program_bimbel: '',
  rencana_tes: null,
  sudah_fasilitas: false,
  tanggal_lahir: null,
  tinggi_badan: null,
  berat_badan: null,
});

/* Preserve existing fee amounts and notes for categories omitted from the import. */
export function mergeImportedStudentFees(importedFees, existingStudent) {
  const mergedFeeDetails = {};
  const existingFeeDetails = existingStudent?.rincian_biaya || {};
  STUDENT_FEE_CATEGORIES.forEach(([feeCategory]) => {
    mergedFeeDetails[feeCategory] = {
      jumlah: importedFees[feeCategory] ?? existingFeeDetails[feeCategory]?.jumlah ?? 0,
      keterangan: existingFeeDetails[feeCategory]?.keterangan || '',
    };
  });
  mergedFeeDetails.total = STUDENT_FEE_CATEGORIES.reduce((total, [feeCategory]) => total + mergedFeeDetails[feeCategory].jumlah, 0);
  return mergedFeeDetails;
}

import { getPhoneNumberDigits, parseNumericAmount } from '../shared/format';
import {
  ADMISSION_TESTS,
  ADMISSION_TESTS_BY_GRADE_LEVEL,
  PROGRAMS_BY_GRADE_LEVEL,
  STUDENT_FEE_CATEGORIES,
  STUDENT_OPTIONS,
  STUDENT_TEXT_FIELDS,
} from './config';

/* Older records may store one test-plan object; current records store an array. */
export function getStudentTestPlans(student) {
  const storedPlans = student.rencana_tes;
  return (Array.isArray(storedPlans) ? storedPlans : storedPlans ? [storedPlans] : []).filter(plan => plan && plan.jenis);
}

export function formatAdmissionTestPlan(plan) {
  return [
    ADMISSION_TESTS[plan.jenis]?.[0] || plan.jenis,
    plan.target,
    plan.lainnya,
    [plan.pilihan1, plan.pilihan2].filter(Boolean).join(' / '),
  ]
    .filter(Boolean)
    .join(' → ');
}

export const FACILITY_STATUS_LABELS = ['Sudah mendapat fasilitas', 'Belum mendapat fasilitas'];
export const getStudentFacilityStatus = student => FACILITY_STATUS_LABELS[student.sudah_fasilitas ? 0 : 1];

export const getStudentSchemaErrorMessage = error =>
  /no_registrasi|nama_kelas|sudah_fasilitas|schema cache|column/i.test(error.message)
    ? 'Kolom baru (no_registrasi / nama_kelas / sudah_fasilitas) belum ada di database. Jalankan supabase/migration.sql di Supabase SQL Editor, lalu simpan lagi. Data di form tidak hilang.'
    : error.message;

export function normalizeInstagramHandle(value) {
  const instagramHandle = value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@+/, '').replace(/\/.*$/, '');
  if (instagramHandle && !/^[\w.]{1,30}$/.test(instagramHandle)) {
    throw Error('Instagram hanya boleh berisi huruf, angka, titik, dan garis bawah (maks. 30 karakter).');
  }
  return instagramHandle && `@${instagramHandle}`;
}

export function parseIndonesianPhoneNumber(rawPhoneNumber, fieldLabel) {
  const phoneDigits = getPhoneNumberDigits(rawPhoneNumber);
  if (phoneDigits && !/^08\d{8,11}$/.test(phoneDigits)) {
    throw Error(`${fieldLabel} tidak valid. Contoh: 0812-3456-7890.`);
  }
  return phoneDigits || null;
}

/* Programs and available admission tests depend on the student's grade level. */
export function getProgramsForGradeLevel(gradeLevel) {
  const availablePrograms = [...(PROGRAMS_BY_GRADE_LEVEL[gradeLevel] || STUDENT_OPTIONS.programOptions)];
  if (!availablePrograms.includes('LAINNYA')) availablePrograms.push('LAINNYA');
  return availablePrograms;
}

export const getAdmissionTestsForGradeLevel = gradeLevel => ADMISSION_TESTS_BY_GRADE_LEVEL[gradeLevel] || [];

export const createEmptyAdmissionTestPlan = () => ({ jenis: '', target: '', lainnya: '', pilihan1: '', pilihan2: '' });

/* Keep only test plans with a selected test and trim every stored value. */
export const normalizeAdmissionTestPlans = testPlans =>
  testPlans
    .map(testPlan => Object.fromEntries(Object.keys(createEmptyAdmissionTestPlan()).map(key => [key, String(testPlan?.[key] ?? '').trim()])))
    .filter(testPlan => testPlan.jenis);

/* Convert student form values into the database payload. */
export function buildStudentDatabasePayload(formValues, admissionTestPlans) {
  const getTrimmedValue = fieldName => String(formValues[fieldName] ?? '').trim();
  const feeDetails = {};
  STUDENT_FEE_CATEGORIES.forEach(([feeKey]) => {
    feeDetails[feeKey] = {
      jumlah: parseNumericAmount(getTrimmedValue(`biaya_${feeKey}`)),
      keterangan: getTrimmedValue(`ket_biaya_${feeKey}`),
    };
  });
  feeDetails.total = STUDENT_FEE_CATEGORIES.reduce((total, [feeKey]) => total + feeDetails[feeKey].jumlah, 0);

  const gradeLevelLabel = getTrimmedValue('tingkat_kelas');
  const normalizedTestPlans = normalizeAdmissionTestPlans(admissionTestPlans);
  const selectedProgram = getTrimmedValue('pilihan_program_bimbel');
  const studentPhoneNumber = parseIndonesianPhoneNumber(formValues.nomor_ponsel, 'Nomor ponsel pelajar');

  return {
    ...Object.fromEntries(STUDENT_TEXT_FIELDS.map(fieldName => [fieldName, getTrimmedValue(fieldName)])),
    nomor_ponsel: studentPhoneNumber ? +studentPhoneNumber : null,
    nomor_ponsel_ayah: parseIndonesianPhoneNumber(formValues.nomor_ponsel_ayah, 'Nomor ponsel ayah'),
    nomor_ponsel_ibu: parseIndonesianPhoneNumber(formValues.nomor_ponsel_ibu, 'Nomor ponsel ibu'),
    instagram: normalizeInstagramHandle(getTrimmedValue('instagram')),
    tingkat_kelas: parseInt(gradeLevelLabel) || null,
    tingkat_kelas_label: gradeLevelLabel,
    pilihan_program_bimbel: selectedProgram === 'LAINNYA' ? `LAINNYA: ${getTrimmedValue('program_bimbel_lainnya')}` : selectedProgram,
    rencana_tes: normalizedTestPlans.length ? normalizedTestPlans : null,
    rincian_biaya: feeDetails,
    sudah_fasilitas: !!formValues.sudah_fasilitas,
    tanggal_lahir: getTrimmedValue('tanggal_lahir') || null,
    tanggal_pendaftaran: getTrimmedValue('tanggal_pendaftaran') || null,
    tinggi_badan: getTrimmedValue('tinggi_badan') ? +getTrimmedValue('tinggi_badan') : null,
    berat_badan: getTrimmedValue('berat_badan') ? +getTrimmedValue('berat_badan') : null,
  };
}

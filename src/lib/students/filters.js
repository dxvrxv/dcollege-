import { GRADE_LEVELS } from '../shared/constants';
import { getStudentGradeLevel, indonesianCollator, normalizeSearchText } from '../shared/format';
import { ADMISSION_TESTS, STUDENT_OPTIONS } from './config';
import { FACILITY_STATUS_LABELS, getStudentFacilityStatus, getStudentTestPlans } from './helpers';

/* Add a definition here to make a new student-list filter available. */
export const STUDENT_FILTER_DEFINITIONS = {
  gradeLevel: { label: 'Tingkat Kelas', values: student => [getStudentGradeLevel(student)], orderedValues: () => GRADE_LEVELS },
  program: { label: 'Program', values: student => [student.pilihan_program_bimbel] },
  className: { label: 'Nama Kelas', values: student => [normalizeSearchText(student.nama_kelas)] },
  school: { label: 'Asal Sekolah', values: student => [normalizeSearchText(student.asal_sekolah)] },
  facility: { label: 'Fasilitas', values: student => [getStudentFacilityStatus(student)], fixedValues: () => FACILITY_STATUS_LABELS },
  admissionTest: { label: 'Rencana tes', values: student => getStudentTestPlans(student).map(plan => ADMISSION_TESTS[plan.jenis]?.[0] || plan.jenis) },
  gender: { label: 'Jenis kelamin', values: student => [student.jenis_kelamin], fixedValues: () => STUDENT_OPTIONS.genderOptions },
  religion: { label: 'Agama', values: student => [student.agama], fixedValues: () => STUDENT_OPTIONS.religionOptions },
  recommendation: { label: 'Rekomendasi', values: student => [normalizeSearchText(student.rekomendasi)] },
  registrationDate: { label: 'Tanggal pendaftaran', isDateRange: true },
};

export const STUDENT_FILTER_IDS = Object.keys(STUDENT_FILTER_DEFINITIONS);

/* Standard filters store selected values; date filters store a from/to range. */
export const createEmptyStudentFilters = () =>
  Object.fromEntries(
    STUDENT_FILTER_IDS.map(filterId => [
      filterId,
      STUDENT_FILTER_DEFINITIONS[filterId].isDateRange ? { from: '', to: '' } : [],
    ]),
  );

export const isStudentFilterActive = (filters, filterId) => {
  const definition = STUDENT_FILTER_DEFINITIONS[filterId];
  return definition.isDateRange ? !!(filters[filterId].from || filters[filterId].to) : filters[filterId].length > 0;
};

export const countActiveStudentFilters = filters =>
  STUDENT_FILTER_IDS.filter(filterId => isStudentFilterActive(filters, filterId)).length;

export const getStudentFilterOptions = (definition, students) =>
  definition.fixedValues
    ? definition.fixedValues()
    : definition.orderedValues
      ? definition.orderedValues().filter(value => students.some(student => definition.values(student).includes(value)))
      : [...new Set(students.flatMap(definition.values).filter(Boolean))].sort(indonesianCollator.compare);

export const getLocalCalendarDateString = rawDate => {
  const date = new Date(rawDate);
  return rawDate && !isNaN(date)
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    : '';
};

export const studentMatchesFilters = (student, filters) =>
  STUDENT_FILTER_IDS.every(filterId => {
    const definition = STUDENT_FILTER_DEFINITIONS[filterId];
    if (definition.isDateRange) {
      const registrationDate = getLocalCalendarDateString(student.tanggal_pendaftaran);
      return (
        !isStudentFilterActive(filters, filterId) ||
        (registrationDate &&
          (!filters[filterId].from || registrationDate >= filters[filterId].from) &&
          (!filters[filterId].to || registrationDate <= filters[filterId].to))
      );
    }
    return !filters[filterId].length || definition.values(student).some(value => filters[filterId].includes(value));
  });

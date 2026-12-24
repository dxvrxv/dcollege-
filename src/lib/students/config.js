/* Student configuration. Update the grade-level program and test maps when application offerings change.

   PROGRAMS_BY_GRADE_LEVEL controls the "Program" options for each grade. Grade labels must match
   GRADE_LEVELS in shared/constants.js. Unlisted grades use all student program options.

   ADMISSION_TESTS_BY_GRADE_LEVEL controls which tests appear for each grade. Add a test to
   ADMISSION_TESTS first, then include its key in the appropriate grade-level entry.
*/

export const STUDENT_PAGE_SIZE = 50;

export const STUDENT_OPTIONS = {
  genderOptions: ['Laki-laki', 'Perempuan'],
  religionOptions: ['Islam', 'Kristen Protestan', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya'],
  educationOptions: ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'],
  programOptions: [
    'ELITE',
    'ELITE PLUS',
    'EXECUTIVE',
    'EXECUTIVE PLUS',
    'SKD',
    'SKD PLUS',
    'UTBK-SNBT',
    'UTBK-SNBT PLUS',
    "11 EXEL'S",
    '11 SMA',
    '11 SMA PLUS',
    '10 SMA',
    '10 SMA PLUS',
    '9 TSF',
    '9 TSF PLUS',
    '8 SMP',
    '7 SMP',
    '7 SMP PLUS',
    '6 SD',
    '6 SD PLUS',
    '5 SD',
    '5 SD PLUS',
    'PRIVAT/GRUP PRIVAT',
    'JASMANI',
    'RENANG',
    'INT. SKD',
    'LAINNYA',
  ],
};

export const ADMISSION_TESTS = {
  'TNI-POLRI': ['Tes masuk TNI-POLRI', ['AKPOL', 'AKMIL', 'S1 UNHAN', 'BINTARA POLRI', 'BINTARA TNI', 'D3 UNHAN', 'KOWAD']],
  KEDINASAN: ['Tes masuk sekolah kedinasan', ['IPDN', 'STAN', 'STIS', 'STMKG', 'STTD', 'STSN', 'STIP', 'POLTEKPIN', 'POLTEKIMIPAS', 'STPN', 'STIN', 'SSN', 'POLTEKPEL', 'POLTEKBANG', 'CPNS', 'BUMN', 'LAINNYA']],
  PTN: ['Tes masuk perguruan tinggi negeri', null],
  SMP_FAVORIT: ['Tes masuk SMP favorit', ['LAINNYA']],
  SMA_FAVORIT: ['Tes masuk SMA favorit', ['SMA TN', 'SMA KRIDA', 'MAN IC', 'SMA PRADITA', 'SMA KEMALA', 'SMAN TT', 'LAINNYA']],
};

const COMMON_PROGRAMS = ['PRIVAT/GRUP PRIVAT', 'JASMANI', 'RENANG'];
const CIVIL_SERVICE_TEST_PREPARATION_PROGRAMS = ['ELITE', 'ELITE PLUS', 'EXECUTIVE', 'EXECUTIVE PLUS', 'SKD', 'SKD PLUS', 'UTBK-SNBT', 'UTBK-SNBT PLUS', 'INT. SKD'];

export const PROGRAMS_BY_GRADE_LEVEL = {
  '5 SD': ['5 SD', '5 SD PLUS', ...COMMON_PROGRAMS],
  '6 SD': ['6 SD', '6 SD PLUS', ...COMMON_PROGRAMS],
  '7 SMP': ['7 SMP', '7 SMP PLUS', ...COMMON_PROGRAMS],
  '8 SMP': ['8 SMP', ...COMMON_PROGRAMS],
  '9 SMP': ['9 TSF', '9 TSF PLUS', ...COMMON_PROGRAMS],
  '10 SMA': ['10 SMA', '10 SMA PLUS', ...COMMON_PROGRAMS],
  '11 SMA': ["11 EXEL'S", '11 SMA', '11 SMA PLUS', ...COMMON_PROGRAMS],
  '12 SMA': [...CIVIL_SERVICE_TEST_PREPARATION_PROGRAMS, ...COMMON_PROGRAMS],
  ALUMNI: [...CIVIL_SERVICE_TEST_PREPARATION_PROGRAMS, ...COMMON_PROGRAMS],
};

export const ADMISSION_TESTS_BY_GRADE_LEVEL = {
  '6 SD': ['SMP_FAVORIT'],
  '9 SMP': ['SMA_FAVORIT'],
  '12 SMA': ['TNI-POLRI', 'KEDINASAN', 'PTN'],
  ALUMNI: ['TNI-POLRI', 'KEDINASAN', 'PTN'],
};

export const STUDENT_FEE_CATEGORIES = [
  ['pendaftaran', 'Pendaftaran'],
  ['bimbel', 'Bimbel'],
  ['jasmani', 'Jasmani'],
  ['lainnya', 'Lainnya'],
];

export const STUDENT_TEXT_FIELDS = [
  'nama_lengkap',
  'no_registrasi',
  'nama_kelas',
  'nama_panggilan',
  'jenis_kelamin',
  'agama',
  'tempat_lahir',
  'alamat_siswa',
  'asal_sekolah',
  'rekomendasi',
  'nama_ayah',
  'pekerjaan_ayah',
  'pendidikan_terakhir_ayah',
  'nama_ibu',
  'pekerjaan_ibu',
  'pendidikan_terakhir_ibu',
  'alamat_orangtua',
  'keterangan_program_bimbel',
];

export const STUDENT_EXCEL_COLUMNS = [
  ['no_registrasi', 'No. registrasi'],
  ['nama_lengkap', 'Nama lengkap'],
  ['nama_panggilan', 'Nama panggilan'],
  ['jenis_kelamin', 'Jenis kelamin'],
  ['agama', 'Agama'],
  ['tempat_lahir', 'Tempat lahir'],
  ['tanggal_lahir', 'Tanggal lahir'],
  ['tinggi_badan', 'Tinggi (cm)'],
  ['berat_badan', 'Berat (kg)'],
  ['asal_sekolah', 'Asal sekolah'],
  ['nomor_ponsel', 'No. ponsel pelajar'],
  ['instagram', 'Instagram'],
  ['alamat_siswa', 'Alamat pelajar'],
  ['rekomendasi', 'Rekomendasi'],
  ['nama_ayah', 'Nama ayah'],
  ['pekerjaan_ayah', 'Pekerjaan ayah'],
  ['nomor_ponsel_ayah', 'No. ponsel ayah'],
  ['pendidikan_terakhir_ayah', 'Pendidikan ayah'],
  ['nama_ibu', 'Nama ibu'],
  ['pekerjaan_ibu', 'Pekerjaan ibu'],
  ['nomor_ponsel_ibu', 'No. ponsel ibu'],
  ['pendidikan_terakhir_ibu', 'Pendidikan ibu'],
  ['alamat_orangtua', 'Alamat orang tua'],
  ['pilihan_program_bimbel', 'Program'],
  ['keterangan_program_bimbel', 'Keterangan program'],
];

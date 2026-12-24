export const PEOPLE_OPTIONS = {
  genderOptions: ['Laki-laki', 'Perempuan'],
  educationOptions: ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'],
};

export const TEACHER_SUBJECTS = [
  'Matematika',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Fisika',
  'Kimia',
  'Biologi',
  'Ekonomi',
  'Geografi',
  'Sejarah',
  'Sosiologi',
  'PPKn',
  'Informatika',
  'Persiapan UTBK',
];

const commonFields = [
  { key: 'nama', label: 'Nama lengkap', aliases: ['nama', 'namalengkap', 'name'], required: true },
  { key: 'nomor_identitas', label: 'NIK / nomor identitas', aliases: ['nomoridentitas', 'nik', 'niknomoridentitas', 'nomorinduk'] },
  { key: 'jenis_kelamin', label: 'Jenis kelamin', aliases: ['jeniskelamin', 'jk', 'gender'] },
  { key: 'tanggal_lahir', label: 'Tanggal lahir', aliases: ['tanggallahir', 'tgllahir'] },
  { key: 'email', label: 'Email', aliases: ['email', 'alamatemail'] },
  { key: 'nomor_ponsel', label: 'Nomor ponsel', aliases: ['nomorponsel', 'ponsel', 'nohp', 'nomorhp'] },
  { key: 'alamat', label: 'Alamat', aliases: ['alamat', 'alamattinggal'] },
  { key: 'pendidikan_terakhir', label: 'Pendidikan terakhir', aliases: ['pendidikanterakhir', 'pendidikan'] },
  { key: 'tanggal_mulai', label: 'Tanggal mulai bekerja', aliases: ['tanggalmulai', 'tanggalmulaibekerja', 'mulaibekerja'] },
  { key: 'active', label: 'Status', aliases: ['status', 'aktif'], type: 'active' },
];

export const PEOPLE_CONFIG = {
  pengajar: {
    title: 'Pengajar',
    fileName: 'pengajar',
    sheetName: 'Data Pengajar',
    fields: [
      ...commonFields.slice(0, 1),
      { key: 'kode_pengajar', label: 'Kode pengajar', aliases: ['kodepengajar', 'kodeguru'] },
      ...commonFields.slice(1, -1),
      { key: 'mata_pelajaran', label: 'Mata pelajaran', aliases: ['matapelajaran', 'matapelajaranyangdiajar', 'mapel'], type: 'list' },
      commonFields.at(-1),
    ],
    columns: [
      ...commonFields.slice(0, 1),
      { key: 'kode_pengajar', label: 'Kode pengajar' },
      ...commonFields.slice(1, -1),
      { key: 'mata_pelajaran', label: 'Mata pelajaran', format: value => (value || []).join(', ') },
      commonFields.at(-1),
    ],
  },
  karyawan: {
    title: 'Karyawan',
    fileName: 'karyawan',
    sheetName: 'Data Karyawan',
    fields: [
      ...commonFields.slice(0, -1),
      { key: 'posisi', label: 'Posisi / jabatan', aliases: ['posisi', 'posisijabatan', 'jabatan'] },
      { key: 'unit_kerja', label: 'Unit kerja', aliases: ['unitkerja', 'unit'] },
      commonFields.at(-1),
    ],
    columns: [
      ...commonFields.slice(0, -1),
      { key: 'posisi', label: 'Posisi / jabatan' },
      { key: 'unit_kerja', label: 'Unit kerja' },
      commonFields.at(-1),
    ],
  },
};

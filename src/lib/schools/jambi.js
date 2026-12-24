/* School name suggestions for the "Asal sekolah" field in Jambi City and nearby areas.

   To add a name, add an uppercase entry to one of the arrays below, following the
   "SMAN 1 JAMBI" style. Order does not matter; duplicates are removed automatically.

   Source: https://referensi.data.kemdikbud.go.id (Jambi Province → Jambi City →
   select a district → download/copy the "Nama Satuan Pendidikan" column).

   Suggestions also include school names already entered for students, so the list grows
   as the application is used. */

const createSequentialSchoolNames = (prefix, firstNumber, lastNumber, suffix = ' JAMBI') =>
  Array.from({ length: lastNumber - firstNumber + 1 }, (_, index) => `${prefix} ${firstNumber + index}${suffix}`);

export const JAMBI_SCHOOL_NAMES = [
  /* ---- Public senior high schools ---- */
  ...createSequentialSchoolNames('SMAN', 1, 12),
  'SMA TITIAN TERAS JAMBI',
  'MAN INSAN CENDEKIA JAMBI',
  ...createSequentialSchoolNames('MAN', 1, 3, ' KOTA JAMBI'),
  ...createSequentialSchoolNames('SMKN', 1, 6, ' KOTA JAMBI'),

  /* ---- Private senior high schools ---- */
  'SMA XAVERIUS 1 JAMBI',
  'SMA SURYA IBU JAMBI',
  'SMA EL MUNDO JAMBI',
  'SMA JAMBI IX LURAH',
  'SMA TRI SUKSES BOARDING SCHOOL JAMBI',
  'SMA INSAN MADANI BOARDING SCHOOL JAMBI',
  'SMA KARUNIA GLOBAL SCHOOL JAMBI',
  'SMA SINAR BIJAKSANA GUANG MING JAMBI',
  'SMA UNGGUL SAKTI JAMBI',

  /* ---- Public junior high schools ---- */
  ...createSequentialSchoolNames('SMPN', 1, 25),

  /* ---- Private junior high schools ---- */
  'SMP XAVERIUS 1 JAMBI',
  'SMP SURYA IBU JAMBI',
  'SMP UNGGUL SAKTI JAMBI',
  'SMP TRI SUKSES BOARDING SCHOOL JAMBI',
  'SMP SINAR BIJAKSANA GUANG MING JAMBI',
  'SMP NOMENSEN JAMBI',
  'SMP NASIONAL SARIPUTRA JAMBI',
  'SMP DHARMA BHAKTI 3 JAMBI',
  'SMP PURNAMA 3 JAMBI',
  'SMP YKP PERTAMINA JAMBI',
  'SMP YPWI MUSLIMAT JAMBI',
  'SMP ATTAUFIQ JAMBI',
  'SMP KARYA MANDIRI JAMBI',
  'SMP HARAPAN BANGSA JAMBI',
  'SMP ALAM AL FATH JAMBI',
  'SMP ISLAM LIMA UTAMA JAMBI',
  'SMPIT AL-MUTHMAINNAH JAMBI',

  /* ---- No elementary-school defaults; suggestions come from student records. ---- */
];

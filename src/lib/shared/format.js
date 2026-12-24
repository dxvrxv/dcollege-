export const formatIndonesianCurrency = amount => 'Rp ' + (Number(amount) || 0).toLocaleString('id-ID');

export const formatDate = (rawDate, includeTime) => {
  const date = new Date(rawDate);
  return rawDate && !isNaN(date)
    ? date.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', ...(includeTime && { hour: '2-digit', minute: '2-digit' }) })
    : '-';
};

/* Phone numbers stored as numbers lose their leading zero, so restore it for display. */
export const ensurePhoneNumberLeadingZero = phoneNumber => {
  const digitsOnly = String(phoneNumber ?? '').replace(/\D/g, '');
  return digitsOnly && (digitsOnly.startsWith('0') ? digitsOnly : `0${digitsOnly}`);
};

export const getStudentGradeLevel = student =>
  student.tingkat_kelas_label ||
  (student.tingkat_kelas ? `${student.tingkat_kelas} ${student.tingkat_kelas <= 6 ? 'SD' : student.tingkat_kelas <= 9 ? 'SMP' : 'SMA'}` : '');

export const getPhoneNumberDigits = phoneNumber => {
  const digitsOnly = String(phoneNumber ?? '').replace(/\D/g, '');
  return digitsOnly.startsWith('62') ? `0${digitsOnly.slice(2)}` : digitsOnly;
};
export const formatPhoneNumber = phoneNumber => getPhoneNumberDigits(phoneNumber).slice(0, 13).replace(/(\d{4})(?=\d)/g, '$1-');

export const parseNumericAmount = value => +String(value ?? '').replace(/\D/g, '') || 0;
export const formatNumericAmount = amount => (amount ? Number(amount).toLocaleString('id-ID') : '');

/* Treat differently cased or spaced school names as equivalent. */
export const normalizeSearchText = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

export const indonesianCollator = new Intl.Collator('id', { numeric: true });

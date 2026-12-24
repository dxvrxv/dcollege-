/* Attendance helpers use the server timezone offset (TZ_OFFSET_MINUTES in the tap API):
   WIB = 420, WITA = 480, WIT = 540. Configure NEXT_PUBLIC_TZ_OFFSET_MINUTES as needed. */
import { loadXLSX } from '../shared/xlsx';
import { showToast } from '../shared/feedback';

export const TIME_ZONE_OFFSET_MINUTES = Number(process.env.NEXT_PUBLIC_TZ_OFFSET_MINUTES ?? 420);

export const ROLE_LABELS = { siswa: 'Pelajar', pengajar: 'Pengajar', karyawan: 'Karyawan' };
export const CHECK_IN_STATUS_LABELS = { ontime: 'Tepat waktu', late: 'Terlambat' };
export const CHECK_OUT_STATUS_LABELS = { ontime: 'Tepat waktu', late: 'Lewat batas' };

const padTwoDigits = value => String(value).padStart(2, '0');
const shiftDateToLocalTime = dateValue => new Date(new Date(dateValue).getTime() + TIME_ZONE_OFFSET_MINUTES * 60_000);

/* Return YYYY-MM-DD in local time rather than UTC. */
export const getTodayDateString = () => shiftDateToLocalTime(Date.now()).toISOString().slice(0, 10);

export function addDaysToDate(dateString, dayOffset) {
  const adjustedDate = new Date(dateString + 'T00:00:00Z');
  adjustedDate.setUTCDate(adjustedDate.getUTCDate() + dayOffset);
  return adjustedDate.toISOString().slice(0, 10);
}

export const formatAttendanceDate = dateString =>
  new Date(dateString + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* Format an ISO timestamp as local HH:mm, or return an empty string when missing. */
export function formatAttendanceTime(isoTimestamp) {
  if (!isoTimestamp) return '';
  const localDate = shiftDateToLocalTime(isoTimestamp);
  return isNaN(localDate) ? '' : `${padTwoDigits(localDate.getUTCHours())}:${padTwoDigits(localDate.getUTCMinutes())}`;
}

export function formatAttendanceDuration(checkInTimestamp, checkOutTimestamp) {
  if (!checkInTimestamp || !checkOutTimestamp) return '';
  const durationMinutes = Math.round((new Date(checkOutTimestamp) - new Date(checkInTimestamp)) / 60_000);
  if (!(durationMinutes >= 0)) return '';
  return durationMinutes >= 60
    ? `${Math.floor(durationMinutes / 60)}j ${durationMinutes % 60}m`
    : `${durationMinutes}m`;
}

export const formatShiftTimeRange = shift =>
  shift ? `${String(shift.start_time).slice(0, 5)}–${String(shift.end_time).slice(0, 5)}` : '';

export async function exportAttendanceXlsx(attendanceRows, attendanceDate) {
  if (!attendanceRows.length) return showToast('Tidak ada data untuk diunduh', 'err');
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const exportRows = attendanceRows.map(attendanceRow => ({
    Tanggal: attendanceDate,
    Nama: attendanceRow.users?.nama ?? '',
    Peran: ROLE_LABELS[attendanceRow.users?.role] ?? attendanceRow.users?.role ?? '',
    Shift: attendanceRow.shifts?.nama_shift ?? '',
    'Jam masuk': formatAttendanceTime(attendanceRow.checkin_at),
    'Status masuk': CHECK_IN_STATUS_LABELS[attendanceRow.checkin_status] ?? '',
    'Jam pulang': formatAttendanceTime(attendanceRow.checkout_at),
    'Status pulang': CHECK_OUT_STATUS_LABELS[attendanceRow.checkout_status] ?? '',
    Durasi: formatAttendanceDuration(attendanceRow.checkin_at, attendanceRow.checkout_at),
  }));
  const worksheet = XLSX.utils.json_to_sheet(exportRows);
  worksheet['!cols'] = Object.keys(exportRows[0]).map(() => ({ wch: 16 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Absensi');
  XLSX.writeFile(workbook, `absensi-${attendanceDate}.xlsx`);
  showToast(`${exportRows.length} data diunduh`);
}

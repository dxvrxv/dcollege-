/* Shared application constants. Add a page under src/app/(dashboard)/ and add its route to NAVIGATION_ITEMS. */
import { APP_CONFIG } from './app-config';

export const STUDENT_TABLE = 'FORMULIR PENDAFTARAN SISWA';
export const GRADE_LEVELS = ['5 SD', '6 SD', '7 SMP', '8 SMP', '9 SMP', '10 SMA', '11 SMA', '12 SMA', 'ALUMNI'];
export const STUDENT_DRAFT_STORAGE_KEY = APP_CONFIG.storage.studentDraft;

export const hasStudentDraft = () => {
  try {
    return !!localStorage.getItem(STUDENT_DRAFT_STORAGE_KEY);
  } catch {
    return false;
  }
};

/* iconName maps to an icon in components/ui/Icon.jsx. Items without href are shown as coming soon. */
export const NAVIGATION_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', href: '/', icon: 'grid' },
  {
    id: 'data',
    label: 'Data Anggota',
    href: '/students',
    icon: 'users',
    desc: 'Kelola data pelajar, pengajar, dan karyawan.',
    children: [
      { id: 'pelajar', label: 'Pelajar', href: '/students' },
      { id: 'pengajar', label: 'Pengajar', href: '/teachers' },
      { id: 'karyawan', label: 'Karyawan', href: '/users' },
    ],
  },
  { id: 'jadwal', label: 'Jadwal', icon: 'cal', desc: 'Jadwal kelas dan pengajar.' },
  {
    id: 'attendance',
    label: 'Absensi',
    href: '/attendance/reports',
    icon: 'check',
    desc: 'Kelola shift, kartu RFID, dan laporan kehadiran.',
    children: [
      { id: 'shift', label: 'Shift', href: '/attendance/shifts' },
      { id: 'kartu', label: 'Data Kartu', href: '/attendance/cards' },
      { id: 'laporan', label: 'Laporan', href: '/attendance/reports' },
    ],
  },
];

export const isNavigationItemActive = (navigationItem, pathname) =>
  !!navigationItem.href && (
    navigationItem.href === '/'
      ? pathname === '/'
      : pathname === navigationItem.href.split('?')[0] ||
        pathname.startsWith(navigationItem.href.split('?')[0] + '/') ||
        !!navigationItem.children?.some(childItem => pathname === childItem.href)
  );

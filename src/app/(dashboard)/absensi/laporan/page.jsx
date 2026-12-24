import { AttendancePage } from './_components/AttendancePage';
import { Suspense } from 'react';

export const metadata = { title: 'Laporan Absensi' };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AttendancePage />
    </Suspense>
  );
}

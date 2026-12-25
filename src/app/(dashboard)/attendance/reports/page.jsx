import { Suspense } from 'react';
import { DataManager } from '@/components/DataManager';
import { attendanceColumns } from '@/components/templates/columns/attendance-columns';

export const metadata = { title: 'Laporan Absensi' };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DataManager title="Attendance Reports" columns={attendanceColumns} role="reports" />
    </Suspense>
  );
}

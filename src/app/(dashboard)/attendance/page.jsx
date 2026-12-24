import { Suspense } from 'react';
import { DataPage } from '@/components/templates/DataPage';
import { attendanceColumns } from '@/components/templates/columns/attendance-columns';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DataPage title="Attendance Reports" columns={attendanceColumns} role="reports" />
    </Suspense>
  );
}

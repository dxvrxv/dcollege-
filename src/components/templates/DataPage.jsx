'use client';

import { DataTable } from '@/components/templates/DataTable';
import { PeopleDataManager } from '@/components/templates/PeopleDataManager';
import { StudentDataManager } from '@/components/templates/StudentDataManager';
import { CardsDataManager } from '@/components/templates/CardsDataManager';
import { AttendanceReportDataManager } from '@/components/templates/AttendanceReportDataManager';
import { ShiftDataManager } from '@/components/templates/ShiftDataManager';

export function DataPage({ role, ...props }) {
  if (role === 'karyawan' || role === 'pengajar' || role === 'school' || role === 'subject') {
    return <PeopleDataManager role={role} {...props} />;
  }
  if (role === 'student') {
    return <StudentDataManager {...props} />;
  }
  if (role === 'cards') {
    return <CardsDataManager {...props} />;
  }
  if (role === 'reports') {
    return <AttendanceReportDataManager {...props} />;
  }
  if (role === 'shifts') {
    return <ShiftDataManager {...props} />;
  }
  if (Array.isArray(props.data) && Array.isArray(props.columns)) {
    return <DataTable {...props} />;
  }
  throw new Error(`Unsupported DataPage role: ${String(role)}`);
}

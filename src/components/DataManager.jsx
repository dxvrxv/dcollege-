'use client';

import { DataTable } from '@/components/DataTable';
import { PeopleDataManager } from '@/components/data/PeopleDataManager';
import { StudentDataManager } from '@/components/data/StudentDataManager';
import { CardsDataManager } from '@/components/data/CardsDataManager';
import { AttendanceReportDataManager } from '@/components/data/AttendanceReportDataManager';
import { ShiftDataManager } from '@/components/data/ShiftDataManager';

export function DataManager({ role, ...props }) {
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
  throw new Error(`Unsupported DataManager role: ${String(role)}`);
}

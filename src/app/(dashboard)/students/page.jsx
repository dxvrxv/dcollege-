import { DataPage } from '@/components/templates/DataPage';
import { studentColumns } from '@/components/templates/columns/student-columns';

export const metadata = { title: 'Students' };

export default function StudentsPage() {
  return <DataPage title="Students" columns={studentColumns} searchKey="name" role="student" />;
}

import { DataManager } from '@/components/DataManager';
import { studentColumns } from '@/components/templates/columns/student-columns';

export const metadata = { title: 'Students' };

export default function StudentsPage() {
  return <DataManager title="Students" columns={studentColumns} searchKey="name" role="student" />;
}

import { DataManager } from '@/components/DataManager';
import { teacherColumns } from '@/components/templates/columns/teacher-columns';

export const metadata = { title: 'Teachers' };

export default function TeachersPage() {
  return <DataManager title="Teachers" columns={teacherColumns} searchKey="name" role="pengajar" />;
}

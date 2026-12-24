import { DataPage } from '@/components/templates/DataPage';
import { teacherColumns } from '@/components/templates/columns/teacher-columns';

export const metadata = { title: 'Teachers' };

export default function TeachersPage() {
  return <DataPage title="Teachers" columns={teacherColumns} searchKey="name" role="pengajar" />;
}

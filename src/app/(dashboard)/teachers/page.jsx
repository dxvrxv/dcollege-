import { PeoplePage } from '@/components/templates/PeoplePage';
import { teacherColumns } from '@/components/templates/columns/teacher-columns';

export const metadata = { title: 'Teachers' };

export default function TeachersPage() {
  return <PeoplePage title="Teachers" columns={teacherColumns} searchKey="name" role="pengajar" />;
}

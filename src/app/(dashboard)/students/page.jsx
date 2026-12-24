import { PeoplePage } from '@/components/templates/PeoplePage';
import { studentColumns } from '@/components/templates/columns/student-columns';

export const metadata = { title: 'Students' };

export default function StudentsPage() {
  return <PeoplePage title="Students" columns={studentColumns} searchKey="name" role="student" />;
}

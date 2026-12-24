import { PeoplePage } from '@/components/templates/PeoplePage';
import { subjectColumns } from '@/components/templates/columns/subject-columns';

export default function SubjectsPage() {
  return <PeoplePage title="Subjects" columns={subjectColumns} searchKey="name" role="subject" />;
}

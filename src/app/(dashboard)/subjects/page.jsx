import { DataPage } from '@/components/templates/DataPage';
import { subjectColumns } from '@/components/templates/columns/subject-columns';

export default function SubjectsPage() {
  return <DataPage title="Subjects" columns={subjectColumns} searchKey="name" role="subject" />;
}

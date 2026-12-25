import { DataManager } from '@/components/DataManager';
import { subjectColumns } from '@/components/templates/columns/subject-columns';

export default function SubjectsPage() {
  return <DataManager title="Subjects" columns={subjectColumns} searchKey="name" role="subject" />;
}

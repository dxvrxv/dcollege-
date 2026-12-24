import { DataTablePage } from '@/components/templates/DataTablePage';
import { subjectColumns } from '@/components/templates/columns/subject-columns';

export default function SubjectsPage() {
  return (
    <DataTablePage
      title="Subjects"
      columns={subjectColumns}
      data={[]}
      searchKey="name"
      filters={[]}
    />
  );
}

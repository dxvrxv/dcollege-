import { DataTablePage } from '@/components/templates/DataTablePage';
import { studentColumns } from '@/components/templates/columns/student-columns';

export default function StudentsPage() {
  return (
    <DataTablePage
      title="Students"
      columns={studentColumns}
      data={[]}
      searchKey="name"
      filters={[]}
    />
  );
}

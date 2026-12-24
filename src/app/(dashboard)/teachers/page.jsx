import { DataTablePage } from '@/components/templates/DataTablePage';
import { teacherColumns } from '@/components/templates/columns/teacher-columns';

export default function TeachersPage() {
  return (
    <DataTablePage
      title="Teachers"
      columns={teacherColumns}
      data={[]}
      searchKey="name"
      filters={[]}
    />
  );
}

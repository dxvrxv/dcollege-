import { DataTablePage } from '@/components/templates/DataTablePage';
import { schoolColumns } from '@/components/templates/columns/school-columns';

export default function SchoolsPage() {
  return (
    <DataTablePage
      title="Schools"
      columns={schoolColumns}
      data={[]}
      searchKey="name"
      filters={[]}
    />
  );
}

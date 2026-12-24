import { DataPage } from '@/components/templates/DataPage';
import { schoolColumns } from '@/components/templates/columns/school-columns';

export default function SchoolsPage() {
  return <DataPage title="Schools" columns={schoolColumns} searchKey="name" role="school" />;
}

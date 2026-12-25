import { DataManager } from '@/components/DataManager';
import { schoolColumns } from '@/components/templates/columns/school-columns';

export default function SchoolsPage() {
  return <DataManager title="Schools" columns={schoolColumns} searchKey="name" role="school" />;
}

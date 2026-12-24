import { PeoplePage } from '@/components/templates/PeoplePage';
import { schoolColumns } from '@/components/templates/columns/school-columns';

export default function SchoolsPage() {
  return <PeoplePage title="Schools" columns={schoolColumns} searchKey="name" role="school" />;
}

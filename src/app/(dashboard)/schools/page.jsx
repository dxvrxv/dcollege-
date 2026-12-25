import { DataManager } from '@/components/DataManager';
import { schoolColumns } from '@/components/templates/columns/school-columns';

const options = {
  importButton: false,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: false,
};

export default function SchoolsPage() {
  return <DataManager title="Schools" columns={schoolColumns} searchKey="name" role="school" options={options} />;
}

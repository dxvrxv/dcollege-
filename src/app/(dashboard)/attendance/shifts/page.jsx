import { DataManager } from '@/components/DataManager';
import { shiftColumns } from '@/components/templates/columns/shift-columns';

export const metadata = { title: 'Shift Absensi' };

const options = {
  importButton: false,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: true,
};

export default function Page() {
  return <DataManager title="Shifts" columns={shiftColumns} role="shifts" options={options} />;
}

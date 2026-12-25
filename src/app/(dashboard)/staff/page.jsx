import { DataManager } from '@/components/DataManager';
import { staffColumns } from '@/components/templates/columns/staff-columns';

export const metadata = { title: 'Staff' };

const options = {
  importButton: true,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: true,
};

export default function StaffPage() {
  return <DataManager title="Staff" columns={staffColumns} searchKey="name" role="karyawan" options={options} />;
}

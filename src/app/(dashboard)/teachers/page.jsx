import { DataManager } from '@/components/DataManager';
import { teacherColumns } from '@/components/templates/columns/teacher-columns';

export const metadata = { title: 'Teachers' };

const options = {
  importButton: true,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: true,
};

export default function TeachersPage() {
  return <DataManager title="Teachers" columns={teacherColumns} searchKey="name" role="pengajar" options={options} />;
}

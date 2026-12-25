import { DataManager } from '@/components/DataManager';
import { studentColumns } from '@/components/templates/columns/student-columns';

export const metadata = { title: 'Students' };

const options = {
  importButton: true,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: true,
};

export default function StudentsPage() {
  return <DataManager title="Students" columns={studentColumns} searchKey="name" role="student" options={options} />;
}

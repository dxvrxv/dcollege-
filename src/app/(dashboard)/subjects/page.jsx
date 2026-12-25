import { DataManager } from '@/components/DataManager';
import { subjectColumns } from '@/components/templates/columns/subject-columns';

const options = {
  importButton: false,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: false,
};

export default function SubjectsPage() {
  return <DataManager title="Subjects" columns={subjectColumns} searchKey="name" role="subject" options={options} />;
}

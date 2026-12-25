import { DataManager } from '@/components/DataManager';
import { rfidCardColumns } from '@/components/templates/columns/rfid-card-columns';

export const metadata = { title: 'Data Kartu RFID' };

const options = {
  importButton: false,
  exportButton: true,
  searchBar: true,
  filterButton: true,
  refreshButton: true,
  insertButton: true,
};

export default function Page() {
  return <DataManager title="RFID Cards" columns={rfidCardColumns} role="cards" options={options} />;
}

import { DataManager } from '@/components/DataManager';
import { rfidCardColumns } from '@/components/templates/columns/rfid-card-columns';

export const metadata = { title: 'Data Kartu RFID' };

export default function Page() {
  return <DataManager title="RFID Cards" columns={rfidCardColumns} role="cards" />;
}

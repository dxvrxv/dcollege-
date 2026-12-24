import { DataPage } from '@/components/templates/DataPage';
import { rfidCardColumns } from '@/components/templates/columns/rfid-card-columns';

export const metadata = { title: 'Data Kartu RFID' };

export default function Page() {
  return <DataPage title="RFID Cards" columns={rfidCardColumns} role="cards" />;
}

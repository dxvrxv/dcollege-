import { DataPage } from '@/components/templates/DataPage';
import { shiftColumns } from '@/components/templates/columns/shift-columns';

export const metadata = { title: 'Shift Absensi' };

export default function Page() {
  return <DataPage title="Shifts" columns={shiftColumns} role="shifts" />;
}

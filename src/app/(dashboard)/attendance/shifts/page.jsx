import { DataManager } from '@/components/DataManager';
import { shiftColumns } from '@/components/templates/columns/shift-columns';

export const metadata = { title: 'Shift Absensi' };

export default function Page() {
  return <DataManager title="Shifts" columns={shiftColumns} role="shifts" />;
}

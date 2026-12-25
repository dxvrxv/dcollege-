import { DataManager } from '@/components/DataManager';
import { staffColumns } from '@/components/templates/columns/staff-columns';

export const metadata = { title: 'Staff' };

export default function StaffPage() {
  return <DataManager title="Staff" columns={staffColumns} searchKey="name" role="karyawan" />;
}

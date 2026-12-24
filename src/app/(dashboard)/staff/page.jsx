import { DataPage } from '@/components/templates/DataPage';
import { staffColumns } from '@/components/templates/columns/staff-columns';

export const metadata = { title: 'Staff' };

export default function StaffPage() {
  return <DataPage title="Staff" columns={staffColumns} searchKey="name" role="karyawan" />;
}

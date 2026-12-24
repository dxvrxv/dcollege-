import { PeoplePage } from '@/components/templates/PeoplePage';
import { staffColumns } from '@/components/templates/columns/staff-columns';

export const metadata = { title: 'Staff' };

export default function StaffPage() {
  return <PeoplePage title="Staff" columns={staffColumns} searchKey="name" role="karyawan" />;
}

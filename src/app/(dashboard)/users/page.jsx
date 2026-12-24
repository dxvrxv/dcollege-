import { PeoplePage } from '@/components/templates/PeoplePage';
import { userColumns } from '@/components/templates/columns/user-columns';

export const metadata = { title: 'Users' };

export default function UsersPage() {
  return <PeoplePage title="Users" columns={userColumns} searchKey="name" role="karyawan" />;
}

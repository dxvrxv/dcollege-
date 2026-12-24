import { DataTablePage } from '@/components/templates/DataTablePage';
import { userColumns } from '@/components/templates/columns/user-columns';

export default function UsersPage() {
  return (
    <DataTablePage
      title="Users"
      columns={userColumns}
      data={[]}
      searchKey="name"
      filters={[]}
    />
  );
}

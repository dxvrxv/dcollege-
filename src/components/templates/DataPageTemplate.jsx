'use client';

import { DataTable } from '@/components/DataTable';

export function DataPageTemplate({
  title,
  description,
  columns = [],
  data = [],
  searchKey,
  options,
  option,
  ...props
}) {
  return (
    <DataTable
      title={title}
      description={description}
      columns={columns}
      data={data}
      searchKey={searchKey}
      options={options || option}
      {...props}
    />
  );
}

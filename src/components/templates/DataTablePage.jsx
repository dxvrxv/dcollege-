'use client';

import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { FilterSelect } from '@/components/ui/FilterSelect';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { Table } from '@/components/ui/Table';
import { TableBody } from '@/components/ui/TableBody';
import { TableCell } from '@/components/ui/TableCell';
import { TableHead } from '@/components/ui/TableHead';
import { TableHeader } from '@/components/ui/TableHeader';
import { TableRow } from '@/components/ui/TableRow';
import { Toolbar } from '@/components/ui/Toolbar';

export function DataTablePage({
  title,
  columns,
  data,
  searchKey,
  filters = [],
  onSearch,
  onFilter,
}) {
  const [searchValue, setSearchValue] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const filteredData = useMemo(() => {
    return data.filter(row => {
      const matchesSearch = !searchValue ||
        String(row[searchKey] ?? '').toLowerCase().includes(searchValue.toLowerCase());
      const matchesFilters = filters.every(filter => {
        const value = filterValues[filter.key];
        return !value || String(row[filter.key] ?? '') === value;
      });
      return matchesSearch && matchesFilters;
    });
  }, [data, filterValues, filters, searchKey, searchValue]);

  const pageCount = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const visibleRows = filteredData.slice((page - 1) * pageSize, page * pageSize);

  const handleSearch = event => {
    const value = event.target.value;
    setSearchValue(value);
    setPage(1);
    onSearch?.(value);
  };

  const handleFilter = (key, value) => {
    setFilterValues(current => ({ ...current, [key]: value }));
    setPage(1);
    onFilter?.(key, value);
  };

  return (
    <section className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
      </div>
      <Card className="overflow-hidden">
        <Toolbar className="p-4">
          <SearchInput value={searchValue} onChange={handleSearch} placeholder={`Search ${title.toLowerCase()}...`} />
          {filters.map(filter => (
            <FilterSelect
              key={filter.key}
              label={filter.label}
              value={filterValues[filter.key] || ''}
              options={filter.options}
              onChange={event => handleFilter(filter.key, event.target.value)}
            />
          ))}
        </Toolbar>
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map(column => <TableHead key={column.key}>{column.label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((row, rowIndex) => (
              <TableRow key={row.id ?? rowIndex}>
                {columns.map(column => (
                  <TableCell key={column.key}>{row[column.key] ?? '-'}</TableCell>
                ))}
              </TableRow>
            ))}
            {!visibleRows.length && (
              <TableRow>
                <TableCell className="text-center text-slate-500" colSpan={columns.length}>No data</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="p-4">
          <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
        </div>
      </Card>
    </section>
  );
}

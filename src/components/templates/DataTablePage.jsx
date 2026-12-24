'use client';

import { useEffect, useMemo, useState } from 'react';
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
  filters,
  onSearch,
  onFilter,
  onVisibleData,
  onRowClick,
  renderCell,
  headerActions,
  description,
  loading = false,
  errorMessage,
  emptyMessage = 'No data',
}) {
  const [searchValue, setSearchValue] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const availableFilters = useMemo(
    () => filters ?? columns.map(column => {
      const values = [...new Set(data.flatMap(row => {
        const value = row[column.key];
        return Array.isArray(value) ? value.map(String) : value == null || value === '' ? [] : [String(value)];
      }))].sort((first, second) => first.localeCompare(second));
      return values.length > 1 && values.length <= 25 ? {
        key: column.key,
        label: column.label,
        options: values.map(value => ({ value, label: value })),
      } : null;
    }).filter(Boolean),
    [columns, data, filters],
  );

  const filteredData = useMemo(() => {
    return data.filter(row => {
      const searchKeys = [...new Set([searchKey, ...columns.map(column => column.key)].filter(Boolean))];
      const searchText = searchKeys
        .map(key => {
          const value = row[key];
          return Array.isArray(value) ? value.join(' ') : value == null ? '' : String(value);
        })
        .join(' ')
        .toLowerCase();
      const matchesSearch = !searchValue || searchText.includes(searchValue.toLowerCase());
      const matchesFilters = availableFilters.every(filter => {
        const value = filterValues[filter.key];
        const rowValue = row[filter.key];
        return !value || (Array.isArray(rowValue)
          ? rowValue.some(item => String(item) === value)
          : String(rowValue ?? '') === value);
      });
      return matchesSearch && matchesFilters;
    });
  }, [availableFilters, columns, data, filterValues, searchKey, searchValue]);

  const pageCount = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const visibleRows = filteredData.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(currentPage => Math.min(currentPage, pageCount));
  }, [pageCount]);

  useEffect(() => {
    onVisibleData?.(filteredData);
  }, [filteredData, onVisibleData]);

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
    <section className="w-full">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
        </div>
        {headerActions && <div className="flex flex-wrap items-center gap-2">{headerActions}</div>}
      </div>
      <Card className="overflow-hidden">
        <Toolbar className="p-4">
          <SearchInput value={searchValue} onChange={handleSearch} placeholder={`Search ${title.toLowerCase()}...`} />
          {availableFilters.map(filter => (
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
            {loading ? (
              <TableRow>
                <TableCell className="text-center text-slate-500" colSpan={columns.length}>Loading...</TableCell>
              </TableRow>
            ) : errorMessage ? (
              <TableRow>
                <TableCell className="text-center text-red-700" colSpan={columns.length}>{errorMessage}</TableCell>
              </TableRow>
            ) : visibleRows.map((row, rowIndex) => (
              <TableRow
                key={row.id ?? rowIndex}
                tabIndex={onRowClick ? 0 : undefined}
                className={onRowClick ? 'cursor-pointer hover:bg-slate-50' : ''}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? event => event.key === 'Enter' && onRowClick(row) : undefined}
              >
                {columns.map(column => (
                  <TableCell key={column.key}>{renderCell ? renderCell(row, column) : row[column.key] ?? '-'}</TableCell>
                ))}
              </TableRow>
            ))}
            {!loading && !errorMessage && !visibleRows.length && (
              <TableRow>
                <TableCell className="text-center text-slate-500" colSpan={columns.length}>{emptyMessage}</TableCell>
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

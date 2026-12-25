'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { Table } from '@/components/ui/Table';
import { TableBody } from '@/components/ui/TableBody';
import { TableCell } from '@/components/ui/TableCell';
import { TableHead } from '@/components/ui/TableHead';
import { TableHeader } from '@/components/ui/TableHeader';
import { TableRow } from '@/components/ui/TableRow';
import { Toolbar } from '@/components/ui/Toolbar';
import { loadXLSX } from '@/lib/shared/xlsx';
import { showToast } from '@/lib/shared/feedback';

function FilterSection({ filter, selectedValues, onToggle }) {
  const [searchQuery, setSearchQuery] = useState('');
  const options = (filter.options || []).map(option => typeof option === 'string'
    ? { value: option, label: option }
    : { value: String(option.value), label: String(option.label ?? option.value) });
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleOptions = normalizedQuery
    ? options.filter(option => option.label.toLowerCase().includes(normalizedQuery))
    : options;

  return (
    <section className="fs">
      <h4>
        {filter.label}
        {selectedValues.length > 0 && <b>{selectedValues.length}</b>}
      </h4>
      {options.length > 8 && (
        <input
          type="search"
          className="fsearch"
          placeholder={`Search ${filter.label.toLowerCase()}...`}
          aria-label={`Search ${filter.label}`}
          value={searchQuery}
          onChange={event => setSearchQuery(event.target.value)}
        />
      )}
      <div className="opts">
        {options.length === 0 ? (
          <p className="muted">No options available.</p>
        ) : visibleOptions.length ? visibleOptions.map(option => (
          <label key={option.value}>
            <input
              type="checkbox"
              checked={selectedValues.includes(option.value)}
              onChange={event => onToggle(filter.key, option.value, event.target.checked)}
            />
            {option.label}
          </label>
        )) : (
          <p className="muted">No matching options.</p>
        )}
      </div>
    </section>
  );
}

function FilterDialog({ title, filters, values, count, onToggle, onClear, onClose }) {
  return (
    <Dialog className="dlg fdlg" label={`Filter ${title.toLowerCase()}`} backdrop onClose={onClose}>
      <header className="fh">
        <h2>Filter {title.toLowerCase()}</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
      </header>
      <div className="fbody">
        {filters.map(filter => (
          <FilterSection
            key={filter.key}
            filter={filter}
            selectedValues={values[filter.key] || []}
            onToggle={onToggle}
          />
        ))}
      </div>
      <footer className="ff">
        <button type="button" className="btn ghost" onClick={onClear}>Clear all filters</button>
        <button type="button" className="btn" onClick={onClose}>Done · {count} {title.toLowerCase()}</button>
      </footer>
    </Dialog>
  );
}

function flattenColumns(columns) {
  return columns.flatMap(column => {
    if (!Array.isArray(column)) return [column];
    if (!column.length || column.length > 2) {
      throw new Error('Grouped table columns must contain one or two fields.');
    }
    return column;
  });
}

function getColumnValue(row, column, renderCell) {
  if (renderCell) return renderCell(row, column);
  const value = row[column.key];
  return Array.isArray(value) ? value.join(', ') : value ?? '-';
}

async function exportVisibleData(rows, columns, title) {
  if (!rows.length) {
    showToast('Tidak ada data untuk diunduh', 'err');
    return;
  }
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const exportColumns = flattenColumns(columns);
  const values = rows.map(row => Object.fromEntries(exportColumns.map(column => {
    const rawValue = row[column.key];
    const value = column.format ? column.format(rawValue, row) : rawValue;
    return [column.label, Array.isArray(value) ? value.join(', ') : value ?? ''];
  })));
  const worksheet = XLSX.utils.json_to_sheet(values);
  worksheet['!cols'] = exportColumns.map(() => ({ wch: 22 }));
  const workbook = XLSX.utils.book_new();
  const sheetName = title.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).trim() || 'Data';
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  showToast(`${values.length} data diunduh`);
}

export function DataTable({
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
  refreshing = false,
  onRefresh,
  onImport,
  onExport,
  initialFilters = {},
  options: configuredOptions,
  option,
  onInsert,
  insertLabel,
  insertAttributes,
}) {
  const [searchValue, setSearchValue] = useState('');
  const [filterValues, setFilterValues] = useState(initialFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const visibleColumns = useMemo(() => columns.map(column => Array.isArray(column) ? column : [column]), [columns]);
  const searchableColumns = useMemo(() => flattenColumns(columns), [columns]);
  const controls = {
    searchBar: true,
    filterButton: true,
    refreshButton: Boolean(onRefresh),
    importButton: Boolean(onImport),
    exportButton: true,
    insertButton: Boolean(onInsert),
    ...(configuredOptions || option),
  };
  const availableFilters = useMemo(
    () => filters ?? searchableColumns.map(column => {
        const values = [...new Set(data.flatMap(row => {
          const value = row[column.key];
          return Array.isArray(value) ? value.map(String) : value == null || value === '' ? [] : [String(value)];
        }))].sort((first, second) => first.localeCompare(second));
        return values.length > 1 ? {
          key: column.key,
          label: column.label,
          options: values.map(value => ({ value, label: value })),
        } : null;
      }).filter(Boolean),
    [data, filters, searchableColumns],
  );

  const filteredData = useMemo(() => {
    return data.filter(row => {
      const searchKeys = [...new Set([searchKey, ...searchableColumns.map(column => column.key)].filter(Boolean))];
      const searchText = searchKeys
        .map(key => {
          const value = row[key];
          return Array.isArray(value) ? value.join(' ') : value == null ? '' : String(value);
        })
        .join(' ')
        .toLowerCase();
      const matchesSearch = !searchValue || searchText.includes(searchValue.toLowerCase());
      const matchesFilters = availableFilters.every(filter => {
        const selectedValues = filterValues[filter.key] || [];
        if (!selectedValues.length) return true;
        const rowValue = row[filter.key];
        const rowValues = Array.isArray(rowValue) ? rowValue.map(String) : [String(rowValue ?? '')];
        return selectedValues.some(value => rowValues.includes(value));
      });
      return matchesSearch && matchesFilters;
    });
  }, [availableFilters, data, filterValues, searchKey, searchableColumns, searchValue]);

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

  const handleFilter = (key, value, checked) => {
    const nextValues = checked
      ? [...new Set([...(filterValues[key] || []), value])]
      : (filterValues[key] || []).filter(selectedValue => selectedValue !== value);
    setFilterValues(current => ({ ...current, [key]: nextValues }));
    setPage(1);
    onFilter?.(key, nextValues);
  };

  const resetFilters = () => {
    setSearchValue('');
    setFilterValues({});
    setPage(1);
    onSearch?.('');
    availableFilters.forEach(filter => onFilter?.(filter.key, []));
  };

  const activeFilterCount = Object.values(filterValues).filter(values => values.length > 0).length;
  const hasActiveFilters = Boolean(searchValue) || activeFilterCount > 0;

  return (
    <section className="w-full">
      <div className="head">
        <div>
          <h1>{title}</h1>
          {description && <p className="muted">{description}</p>}
        </div>
        <div className="row">
          {controls.refreshButton && onRefresh && (
            <button type="button" className="icon-btn" aria-label="Refresh data" disabled={refreshing} onClick={onRefresh}>
              <Icon name="refresh" />
            </button>
          )}
          {controls.importButton && onImport && <button type="button" className="btn ghost" onClick={onImport}><Icon name="up" />Import Excel</button>}
          {controls.exportButton && (
            <button type="button" className="btn ghost" onClick={() => (onExport || (rows => exportVisibleData(rows, columns, title)))(filteredData)}>
              <Icon name="down" />Export Excel
            </button>
          )}
          {controls.insertButton && onInsert && (
            <button type="button" className="btn" onClick={onInsert} {...insertAttributes}><Icon name="plus" />{insertLabel || `Add ${title.toLowerCase()}`}</button>
          )}
          {headerActions}
        </div>
      </div>
      <Toolbar className="toolbar">
        {controls.searchBar && (
          <div className="search">
            <Icon name="search" />
            <SearchInput value={searchValue} onChange={handleSearch} placeholder={`Search ${title.toLowerCase()}...`} aria-label={`Search ${title}`} />
          </div>
        )}
        {controls.filterButton && availableFilters.length > 0 && (
          <button type="button" className="btn ghost" onClick={() => setFilterOpen(true)} aria-haspopup="dialog">
            <Icon name="filter" size={16} />
            Filter
            {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
          </button>
        )}
        {hasActiveFilters && <button type="button" className="btn ghost" onClick={resetFilters}>Reset</button>}
      </Toolbar>
      <Card className="card tbl-wrap">
        <Table className="tbl">
          <TableHeader>
            <TableRow>
              {visibleColumns.map((group, index) => (
                <TableHead key={group.map(column => column.key).join('-') || index}>
                  {group.map(column => column.label).join(' / ')}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell className="text-center text-slate-500" colSpan={visibleColumns.length}>Loading...</TableCell>
              </TableRow>
            ) : errorMessage ? (
              <TableRow>
                <TableCell className="text-center text-red-700" colSpan={visibleColumns.length}>{errorMessage}</TableCell>
              </TableRow>
            ) : visibleRows.map((row, rowIndex) => (
              <TableRow
                key={row.id ?? rowIndex}
                data-id={onRowClick ? row.id ?? rowIndex : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? event => event.key === 'Enter' && onRowClick(row) : undefined}
              >
                {visibleColumns.map((group, index) => (
                  <TableCell key={group.map(column => column.key).join('-') || index}>
                    {group.length === 1
                      ? getColumnValue(row, group[0], renderCell)
                      : <div className="grid gap-1">{group.map((column, fieldIndex) => (
                          <span key={column.key} className="block">
                            {renderCell
                              ? getColumnValue(row, column, renderCell)
                              : fieldIndex === 0
                                ? <b>{getColumnValue(row, column)}</b>
                                : <small className="block text-slate-500">{getColumnValue(row, column)}</small>}
                          </span>
                        ))}</div>}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {!loading && !errorMessage && !visibleRows.length && (
              <TableRow>
                <TableCell className="empty" colSpan={visibleColumns.length}>{emptyMessage}</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="p-4">
          <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
        </div>
      </Card>
      {filterOpen && (
        <FilterDialog
          title={title}
          filters={availableFilters}
          values={filterValues}
          count={filteredData.length}
          onToggle={handleFilter}
          onClear={resetFilters}
          onClose={() => setFilterOpen(false)}
        />
      )}
    </section>
  );
}

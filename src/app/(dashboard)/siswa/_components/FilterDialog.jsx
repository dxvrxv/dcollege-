'use client';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { STUDENT_FILTER_DEFINITIONS, STUDENT_FILTER_IDS, createEmptyStudentFilters, getStudentFilterOptions } from '@/lib/students/filters';

function Section({ id, filters, all, onToggle }) {
  const definition = STUDENT_FILTER_DEFINITIONS[id];
  const selectedValues = filters[id];
  const [searchQuery, setSearchQuery] = useState('');
  const options = getStudentFilterOptions(definition, all);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  return (
    <section className="fs">
      <h4>
        {definition.label}
        {selectedValues.length ? <> <b>{selectedValues.length}</b></> : null}
      </h4>
      {options.length > 8 && (
        <input type="search" className="fsearch" placeholder={`Cari ${definition.label.toLowerCase()}…`} aria-label={`Cari ${definition.label}`} value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
      )}
      <div className="opts">
        {options.length ? (
          options.map(option => (
            <label key={option} hidden={!!normalizedSearchQuery && !option.toLowerCase().includes(normalizedSearchQuery)}>
              <input type="checkbox" checked={selectedValues.includes(option)} onChange={event => onToggle(id, option, event.target.checked)} />
              {option}
            </label>
          ))
        ) : (
          <p className="muted">Belum ada data.</p>
        )}
      </div>
    </section>
  );
}

/* One popup contains every filter; selections apply to the underlying list immediately. */
export default function FilterDialog({ filters, setFilters, all, count, onClose }) {
  const toggleFilterValue = (filterId, filterValue, isSelected) =>
    setFilters(currentFilters => ({
      ...currentFilters,
      [filterId]: isSelected ? [...currentFilters[filterId], filterValue] : currentFilters[filterId].filter(value => value !== filterValue),
    }));
  const setDateRangeValue = (dateRangeKey, dateValue) =>
    setFilters(currentFilters => {
      const dateRange = { ...currentFilters.tgl, [dateRangeKey]: dateValue };
      if (dateRange.from && dateRange.to && dateRange.from > dateRange.to) dateRange[dateRangeKey === 'from' ? 'to' : 'from'] = dateValue; // Keep the date range in chronological order.
      return { ...currentFilters, tgl: dateRange };
    });

  return (
    <Dialog className="dlg fdlg" label="Filter pelajar" backdrop onClose={onClose}>
      <header className="fh">
        <h2>Filter</h2>
        <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
      </header>
      <div className="fbody">
        {STUDENT_FILTER_IDS.map(id =>
          STUDENT_FILTER_DEFINITIONS[id].date ? (
            <section className="fs" key={id}>
              <h4>{STUDENT_FILTER_DEFINITIONS[id].label}</h4>
              <div className="dr2">
                <label>Dari<input type="date" value={filters.tgl.from} onChange={event => setDateRangeValue('from', event.target.value)} /></label>
                <label>Sampai<input type="date" value={filters.tgl.to} onChange={event => setDateRangeValue('to', event.target.value)} /></label>
              </div>
            </section>
          ) : (
            <Section key={id} id={id} filters={filters} all={all} onToggle={toggleFilterValue} />
          ),
        )}
      </div>
      <footer className="ff">
        <button type="button" className="btn ghost" onClick={() => setFilters(createEmptyStudentFilters())}>Hapus semua filter</button>
        <button type="button" className="btn" onClick={onClose}>Selesai · {count} pelajar</button>
      </footer>
    </Dialog>
  );
}

'use client';

import { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';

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

export function FilterDialog({ title, filters, values, count, onToggle, onClear, onClose }) {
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

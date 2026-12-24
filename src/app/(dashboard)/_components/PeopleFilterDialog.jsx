'use client';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';

export default function PeopleFilterDialog({ title, fields, filters, setFilters, count, onClose }) {
  const toggle = (key, value, checked) =>
    setFilters(current => ({
      ...current,
      [key]: checked ? [...(current[key] || []), value] : (current[key] || []).filter(item => item !== value),
    }));

  const setDate = (key, bound, value) =>
    setFilters(current => {
      const range = { from: '', to: '', ...current[key], [bound]: value };
      if (range.from && range.to && range.from > range.to) range[bound === 'from' ? 'to' : 'from'] = value;
      return { ...current, [key]: range };
    });

  return (
    <Dialog className="dlg fdlg" label={`Filter ${title.toLowerCase()}`} backdrop onClose={onClose}>
      <header className="fh">
        <h2>Filter {title.toLowerCase()}</h2>
        <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
      </header>
      <div className="fbody">
        {fields.map(field => (
          <section className="fs" key={field.key}>
            <h4>{field.label}</h4>
            {field.type === 'date' ? (
              <div className="dr2">
                <label>Dari<input type="date" value={filters[field.key]?.from || ''} onChange={event => setDate(field.key, 'from', event.target.value)} /></label>
                <label>Sampai<input type="date" value={filters[field.key]?.to || ''} onChange={event => setDate(field.key, 'to', event.target.value)} /></label>
              </div>
            ) : field.options.length ? (
              <div className="opts">
                {field.options.map(option => {
                  const value = typeof option === 'string' ? option : option.value;
                  const label = typeof option === 'string' ? option : option.label;
                  return (
                    <label key={value}>
                      <input type="checkbox" checked={(filters[field.key] || []).includes(value)} onChange={event => toggle(field.key, value, event.target.checked)} />
                      {label}
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="muted">Belum ada data.</p>
            )}
          </section>
        ))}
      </div>
      <footer className="ff">
        <button type="button" className="btn ghost" onClick={() => setFilters(current => Object.fromEntries(Object.keys(current).map(key => [key, Array.isArray(current[key]) ? [] : { from: '', to: '' }])))}>
          Hapus semua filter
        </button>
        <button type="button" className="btn" onClick={onClose}>Selesai · {count} {title.toLowerCase()}</button>
      </footer>
    </Dialog>
  );
}

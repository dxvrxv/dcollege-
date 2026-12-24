'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';
import Dialog from '@/components/ui/Dialog';
import { STUDENT_FILTER_DEFINITIONS, STUDENT_FILTER_IDS, createEmptyStudentFilters, getStudentFilterOptions } from '@/lib/students/filters';

function Section({ id, filters, all, onToggle }) {
  const d = STUDENT_FILTER_DEFINITIONS[id];
  const sel = filters[id];
  const [q, setQ] = useState('');
  const o = getStudentFilterOptions(d, all);
  const ql = q.trim().toLowerCase();
  return (
    <section className="fs">
      <h4>
        {d.label}
        {sel.length ? <> <b>{sel.length}</b></> : null}
      </h4>
      {o.length > 8 && (
        <input type="search" className="fsearch" placeholder={`Cari ${d.label.toLowerCase()}…`} aria-label={`Cari ${d.label}`} value={q} onChange={e => setQ(e.target.value)} />
      )}
      <div className="opts">
        {o.length ? (
          o.map(v => (
            <label key={v} hidden={!!ql && !v.toLowerCase().includes(ql)}>
              <input type="checkbox" checked={sel.includes(v)} onChange={e => onToggle(id, v, e.target.checked)} />
              {v}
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
  const toggle = (id, v, on) => setFilters(f => ({ ...f, [id]: on ? [...f[id], v] : f[id].filter(x => x !== v) }));
  const setDate = (key, value) =>
    setFilters(f => {
      const t = { ...f.tgl, [key]: value };
      if (t.from && t.to && t.from > t.to) t[key === 'from' ? 'to' : 'from'] = value; // Keep the date range in chronological order.
      return { ...f, tgl: t };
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
                <label>Dari<input type="date" value={filters.tgl.from} onChange={e => setDate('from', e.target.value)} /></label>
                <label>Sampai<input type="date" value={filters.tgl.to} onChange={e => setDate('to', e.target.value)} /></label>
              </div>
            </section>
          ) : (
            <Section key={id} id={id} filters={filters} all={all} onToggle={toggle} />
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

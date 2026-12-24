'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import FilterDialog from './FilterDialog';
import ImportDialog from './ImportDialog';
import StudentDetail from './StudentDetail';
import StudentForm from './StudentForm';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { GRADE_LEVELS, STUDENT_TABLE, hasStudentDraft } from '@/lib/shared/constants';
import { indonesianCollator, formatDate, getStudentGradeLevel, normalizeSearchText, ensurePhoneNumberLeadingZero } from '@/lib/shared/format';
import { exportStudentRowsToXlsx } from '@/lib/students/excel';
import { JAMBI_SCHOOL_NAMES } from '@/lib/schools/jambi';
import { STUDENT_PAGE_SIZE } from '@/lib/students/config';
import { createEmptyStudentFilters, countActiveStudentFilters, studentMatchesFilters } from '@/lib/students/filters';
import { showToast } from '@/lib/shared/feedback';

const COLS = [['nama_lengkap', 'Pelajar'], ['kelas', 'Tingkat Kelas'], ['nama_kelas', 'Nama Kelas'], ['pilihan_program_bimbel', 'Program'], ['tanggal_pendaftaran', 'Terdaftar']];

export default function StudentPage() {
  const [all, setAll] = useState([]);
  const [rfidByStudent, setRfidByStudent] = useState({});
  const [rfidLoadError, setRfidLoadError] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState(createEmptyStudentFilters);
  const [sort, setSort] = useState({ k: '', d: 1 });
  const [limit, setLimit] = useState(STUDENT_PAGE_SIZE);
  const [viewId, setViewId] = useState(null);
  const [editing, setEditing] = useState(null); // null, 'new', or a student record
  const [filterOpen, setFilterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [draftFlag, setDraftFlag] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [students, cards] = await Promise.all([
      fetchAllRows(() => supabaseClient.from(STUDENT_TABLE).select('*').is('deleted_at', null).order('id', { ascending: false })),
      fetchAllRows(() => supabaseClient.from('users').select('student_id,rfid_uid,active').eq('role', 'siswa').not('student_id', 'is', null)),
    ]);
    setRefreshing(false);
    if (students.error) {
      showToast('Gagal memuat data: ' + students.error.message, 'err');
      setStatus('error');
      return null;
    }
    setAll(students.data || []);
    if (cards.error) {
      setRfidByStudent({});
      setRfidLoadError(true);
      showToast('Gagal memuat data kartu pelajar: ' + cards.error.message, 'err');
    } else {
      setRfidLoadError(false);
      setRfidByStudent(Object.fromEntries((cards.data || []).map(card => [String(card.student_id), card])));
    }
    setLoaded(true);
    setStatus('ready');
    return students.data || [];
  }, []);

  /* Load student data and support ?new=1 and ?id=123 links from the dashboard. */
  useEffect(() => {
    let alive = true;
    setDraftFlag(hasStudentDraft());
    load().then(data => {
      if (!alive || !data) return;
      const sp = new URLSearchParams(window.location.search);
      const s = data.find(x => String(x.id) === String(sp.get('id')));
      if (sp.has('new')) setEditing('new');
      else if (s) setViewId(s.id);
      window.history.replaceState(null, '', window.location.pathname);
    });
    return () => {
      alive = false;
    };
  }, [load]);

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput), 200);
    return () => clearTimeout(t);
  }, [qInput]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const r = all.filter(
      s =>
        studentMatchesFilters(s, filters) &&
        (!ql || [s.nama_lengkap, s.no_registrasi, s.nama_panggilan, s.asal_sekolah, s.nama_kelas, s.nama_ayah, s.nama_ibu, s.instagram, ensurePhoneNumberLeadingZero(s.nomor_ponsel)].join(' ').toLowerCase().includes(ql)),
    );
    if (sort.k) {
      const g = s => (sort.k === 'kelas' ? GRADE_LEVELS.indexOf(getStudentGradeLevel(s)) : String(s[sort.k] ?? '').toLowerCase());
      r.sort((a, b) => (typeof g(a) === 'number' ? g(a) - g(b) : indonesianCollator.compare(g(a), g(b))) * sort.d);
    }
    return r;
  }, [all, q, filters, sort]);

  useEffect(() => setLimit(STUDENT_PAGE_SIZE), [rows]);

  /* Suggestions combine the Jambi defaults with school names already used by students. */
  const schools = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const n of [...JAMBI_SCHOOL_NAMES, ...all.map(s => s.asal_sekolah)]) {
      const t = String(n ?? '').trim();
      const k = normalizeSearchText(t);
      if (t && !seen.has(k)) {
        seen.add(k);
        out.push(t);
      }
    }
    return out;
  }, [all]);
  const classNameSuggestions = useMemo(
    () => [...new Set(all.map(student => (student.nama_kelas || '').trim()).filter(Boolean))].sort(indonesianCollator.compare),
    [all],
  );

  const viewed = viewId != null ? all.find(x => String(x.id) === String(viewId)) : null;
  useEffect(() => {
    if (viewId != null && loaded && !viewed) setViewId(null); // The viewed student is no longer in the list.
  }, [viewId, loaded, viewed]);

  const active = qInput || countActiveStudentFilters(filters);
  const nFilter = countActiveStudentFilters(filters);
  const reset = () => {
    setQInput('');
    setQ('');
    setFilters(createEmptyStudentFilters());
  };
  const onSort = k => setSort(s => ({ k, d: s.k === k ? -s.d : 1 }));

  /* Closing without saving returns edits to the detail view and keeps new-student drafts. */
  const closeForm = () => {
    const s = editing;
    setEditing(null);
    if (s && s !== 'new') setViewId(s.id);
  };
  const saved = async id => {
    setEditing(null);
    await load();
    if (id != null) setViewId(id);
  };

  return (
    <>
      <div className="head">
        <div>
          <h1>Pelajar</h1>
          <p className="muted">{!loaded ? 'Memuat data…' : rows.length === all.length ? `${all.length} pelajar` : `${rows.length} dari ${all.length} pelajar`}</p>
        </div>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={load}><Icon name="refresh" /></button>
          <button type="button" className="btn ghost" onClick={() => setImportOpen(true)}><Icon name="up" />Impor Excel</button>
          <button type="button" className="btn ghost" onClick={() => exportStudentRowsToXlsx(rows)}><Icon name="down" />Unduh Excel</button>
          <button type="button" className="btn" data-draft={draftFlag ? '' : undefined} onClick={() => setEditing('new')}><Icon name="plus" />Tambah pelajar</button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input type="search" placeholder="Cari nama, No. Reg, sekolah, orang tua, atau nomor…" aria-label="Cari pelajar" value={qInput} onChange={e => setQInput(e.target.value)} />
        </div>
        <button type="button" className="btn ghost" id="fOpen" onClick={() => setFilterOpen(true)}>
          <Icon name="filter" size={16} />Filter{nFilter ? <b>{nFilter}</b> : null}
        </button>
        {active ? <button type="button" className="btn ghost" onClick={reset}>Reset</button> : null}
      </div>

      <div className="card tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              {COLS.map(([k, l]) => (
                <th key={k} data-sort={k} data-dir={sort.k === k ? sort.d : undefined} onClick={() => onSort(k)}>{l}</th>
              ))}
              <th>Data Kartu</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {status === 'error' ? (
              <tr><td colSpan={7} className="empty">Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
            ) : !loaded ? (
              <tr><td colSpan={7} className="empty">Memuat data…</td></tr>
            ) : rows.length ? (
              rows.slice(0, limit).map(s => {
                const hp = ensurePhoneNumberLeadingZero(s.nomor_ponsel || s.nomor_ponsel_ayah || s.nomor_ponsel_ibu);
                const k = getStudentGradeLevel(s);
                const open = () => setViewId(s.id);
                return (
                  <tr key={s.id} data-id={s.id} tabIndex={0} onClick={e => !e.target.closest('a') && open()} onKeyDown={e => e.key === 'Enter' && e.target === e.currentTarget && open()}>
                    <td className="c-name">
                      <b>{s.nama_lengkap || '-'}</b>
                      <small>{s.no_registrasi ? <span className="reg">{s.no_registrasi}</span> : null}{s.asal_sekolah || ''}</small>
                    </td>
                    <td className="c-kelas">{k ? <span className="pill">{k}</span> : '-'}</td>
                    <td className="c-nk">{s.nama_kelas || '-'}</td>
                    <td className="c-prog">{s.pilihan_program_bimbel || '-'}</td>
                    <td className="c-date">{formatDate(s.tanggal_pendaftaran)}</td>
                    <td>{rfidLoadError ? <span className="muted">Tidak dapat dimuat</span> : rfidByStudent[String(s.id)]?.rfid_uid ? <><small>{rfidByStudent[String(s.id)].rfid_uid}</small><small className={rfidByStudent[String(s.id)].active ? 'pill ok' : 'pill bad'}>{rfidByStudent[String(s.id)].active ? 'Aktif' : 'Nonaktif'}</small></> : <span className="muted">Belum terdaftar</span>}</td>
                    <td className="c-act">
                      {hp ? (
                        <a className="icon-btn" href={`https://wa.me/62${hp.slice(1)}`} target="_blank" rel="noopener noreferrer" title="Hubungi lewat WhatsApp" aria-label={`WhatsApp ${s.nama_lengkap}`}>
                          <Icon name="chat" />
                        </a>
                      ) : null}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="empty">{all.length ? 'Tidak ada pelajar yang cocok dengan filter.' : 'Belum ada pelajar. Klik “Tambah pelajar” untuk memulai.'}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button type="button" className="btn ghost more" onClick={() => setLimit(l => l + STUDENT_PAGE_SIZE)}>Tampilkan {Math.min(STUDENT_PAGE_SIZE, rows.length - limit)} lagi</button>
      )}

      {viewed && !editing && (
        <StudentDetail
          key={viewed.id}
          studentRecord={viewed}
          rfid={rfidByStudent[String(viewed.id)] || null}
          rfidLoadError={rfidLoadError}
          onClose={() => setViewId(null)}
          onEdit={() => {
            setViewId(null);
            setEditing(viewed);
          }}
          onDeleted={() => {
            setViewId(null);
            load();
          }}
        />
      )}
      {editing && (
        <StudentForm
          key={editing === 'new' ? 'new' : editing.id}
          student={editing === 'new' ? null : editing}
          schools={schools}
          classNameSuggestions={classNameSuggestions}
          onClose={closeForm}
          onSaved={saved}
          onDraftChange={() => setDraftFlag(hasStudentDraft())}
        />
      )}
      {filterOpen && <FilterDialog filters={filters} setFilters={setFilters} all={all} count={rows.length} onClose={() => setFilterOpen(false)} />}
      {importOpen && <ImportDialog existingStudents={all} onClose={() => setImportOpen(false)} onDone={load} />}
    </>
  );
}

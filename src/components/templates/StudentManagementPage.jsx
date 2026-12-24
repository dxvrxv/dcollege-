'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { StudentFilterDialog } from '@/components/templates/StudentFilterDialog';
import { StudentImportDialog } from '@/components/templates/StudentImportDialog';
import { StudentDetail } from '@/components/templates/StudentDetail';
import { StudentForm } from '@/components/templates/StudentForm';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { GRADE_LEVELS, STUDENT_TABLE, hasStudentDraft } from '@/lib/shared/constants';
import { indonesianCollator, formatDate, getStudentGradeLevel, normalizeSearchText, ensurePhoneNumberLeadingZero } from '@/lib/shared/format';
import { exportStudentRowsToXlsx } from '@/lib/students/excel';
import { JAMBI_SCHOOL_NAMES } from '@/lib/schools/jambi';
import { STUDENT_PAGE_SIZE } from '@/lib/students/config';
import { createEmptyStudentFilters, countActiveStudentFilters, studentMatchesFilters } from '@/lib/students/filters';
import { showToast } from '@/lib/shared/feedback';

const STUDENT_COLUMNS = [['nama_lengkap', 'Pelajar'], ['kelas', 'Tingkat Kelas'], ['nama_kelas', 'Nama Kelas'], ['pilihan_program_bimbel', 'Program'], ['tanggal_pendaftaran', 'Terdaftar']];

export function StudentManagementPage() {
  const [all, setAll] = useState([]);
  const [rfidByStudent, setRfidByStudent] = useState({});
  const [rfidLoadError, setRfidLoadError] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState(createEmptyStudentFilters);
  const [sort, setSort] = useState({ key: '', direction: 1 });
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
      const searchParameters = new URLSearchParams(window.location.search);
      const linkedStudent = data.find(student => String(student.id) === String(searchParameters.get('id')));
      if (searchParameters.has('new')) setEditing('new');
      else if (linkedStudent) setViewId(linkedStudent.id);
      window.history.replaceState(null, '', window.location.pathname);
    });
    return () => {
      alive = false;
    };
  }, [load]);

  useEffect(() => {
    const searchDebounceTimeout = setTimeout(() => setSearchQuery(searchInput), 200);
    return () => clearTimeout(searchDebounceTimeout);
  }, [searchInput]);

  const rows = useMemo(() => {
    const normalizedSearchQuery = searchQuery.trim().toLowerCase();
    const filteredStudents = all.filter(
      student =>
        studentMatchesFilters(student, filters) &&
        (!normalizedSearchQuery || [student.nama_lengkap, student.no_registrasi, student.nama_panggilan, student.asal_sekolah, student.nama_kelas, student.nama_ayah, student.nama_ibu, student.instagram, ensurePhoneNumberLeadingZero(student.nomor_ponsel)].join(' ').toLowerCase().includes(normalizedSearchQuery)),
    );
    if (sort.key) {
      const getSortValue = student => (sort.key === 'kelas' ? GRADE_LEVELS.indexOf(getStudentGradeLevel(student)) : String(student[sort.key] ?? '').toLowerCase());
      filteredStudents.sort((firstStudent, secondStudent) => (typeof getSortValue(firstStudent) === 'number' ? getSortValue(firstStudent) - getSortValue(secondStudent) : indonesianCollator.compare(getSortValue(firstStudent), getSortValue(secondStudent))) * sort.direction);
    }
    return filteredStudents;
  }, [all, searchQuery, filters, sort]);

  useEffect(() => setLimit(STUDENT_PAGE_SIZE), [rows]);

  /* Suggestions combine the Jambi defaults with school names already used by students. */
  const schools = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const schoolName of [...JAMBI_SCHOOL_NAMES, ...all.map(student => student.asal_sekolah)]) {
      const normalizedSchoolName = String(schoolName ?? '').trim();
      const normalizedSchoolKey = normalizeSearchText(normalizedSchoolName);
      if (normalizedSchoolName && !seen.has(normalizedSchoolKey)) {
        seen.add(normalizedSchoolKey);
        out.push(normalizedSchoolName);
      }
    }
    return out;
  }, [all]);
  const classNameSuggestions = useMemo(
    () => [...new Set(all.map(student => (student.nama_kelas || '').trim()).filter(Boolean))].sort(indonesianCollator.compare),
    [all],
  );

  const viewed = viewId != null ? all.find(student => String(student.id) === String(viewId)) : null;
  useEffect(() => {
    if (viewId != null && loaded && !viewed) setViewId(null); // The viewed student is no longer in the list.
  }, [viewId, loaded, viewed]);

  const hasActiveFilters = searchInput || countActiveStudentFilters(filters);
  const activeFilterCount = countActiveStudentFilters(filters);
  const reset = () => {
    setSearchInput('');
    setSearchQuery('');
    setFilters(createEmptyStudentFilters());
  };
  const toggleStudentSort = sortKey =>
    setSort(currentSort => ({ key: sortKey, direction: currentSort.key === sortKey ? -currentSort.direction : 1 }));

  /* Closing without saving returns edits to the detail view and keeps new-student drafts. */
  const closeForm = () => {
    const editedStudent = editing;
    setEditing(null);
    if (editedStudent && editedStudent !== 'new') setViewId(editedStudent.id);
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
          <input type="search" placeholder="Cari nama, No. Reg, sekolah, orang tua, atau nomor…" aria-label="Cari pelajar" value={searchInput} onChange={event => setSearchInput(event.target.value)} />
        </div>
        <button type="button" className="btn ghost" id="fOpen" onClick={() => setFilterOpen(true)}>
          <Icon name="filter" size={16} />Filter{activeFilterCount ? <b>{activeFilterCount}</b> : null}
        </button>
        {hasActiveFilters ? <button type="button" className="btn ghost" onClick={reset}>Reset</button> : null}
      </div>

      <div className="card tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              {STUDENT_COLUMNS.map(([columnKey, columnLabel]) => (
                <th key={columnKey} data-sort={columnKey} data-dir={sort.key === columnKey ? sort.direction : undefined} onClick={() => toggleStudentSort(columnKey)}>{columnLabel}</th>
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
              rows.slice(0, limit).map(student => {
                const contactPhoneNumber = ensurePhoneNumberLeadingZero(student.nomor_ponsel || student.nomor_ponsel_ayah || student.nomor_ponsel_ibu);
                const gradeLevel = getStudentGradeLevel(student);
                const openStudentDetail = () => setViewId(student.id);
                return (
                  <tr key={student.id} data-id={student.id} tabIndex={0} onClick={event => !event.target.closest('a') && openStudentDetail()} onKeyDown={event => event.key === 'Enter' && event.target === event.currentTarget && openStudentDetail()}>
                    <td className="c-name">
                      <b>{student.nama_lengkap || '-'}</b>
                      <small>{student.no_registrasi ? <span className="reg">{student.no_registrasi}</span> : null}{student.asal_sekolah || ''}</small>
                    </td>
                    <td className="c-kelas">{gradeLevel ? <span className="pill">{gradeLevel}</span> : '-'}</td>
                    <td className="c-nk">{student.nama_kelas || '-'}</td>
                    <td className="c-prog">{student.pilihan_program_bimbel || '-'}</td>
                    <td className="c-date">{formatDate(student.tanggal_pendaftaran)}</td>
                    <td>{rfidLoadError ? <span className="muted">Tidak dapat dimuat</span> : rfidByStudent[String(student.id)]?.rfid_uid ? <><small>{rfidByStudent[String(student.id)].rfid_uid}</small><small className={rfidByStudent[String(student.id)].active ? 'pill ok' : 'pill bad'}>{rfidByStudent[String(student.id)].active ? 'Aktif' : 'Nonaktif'}</small></> : <span className="muted">Belum terdaftar</span>}</td>
                    <td className="c-act">
                      {contactPhoneNumber ? (
                        <a className="icon-btn" href={`https://wa.me/62${contactPhoneNumber.slice(1)}`} target="_blank" rel="noopener noreferrer" title="Hubungi lewat WhatsApp" aria-label={`WhatsApp ${student.nama_lengkap}`}>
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
        <button type="button" className="btn ghost more" onClick={() => setLimit(currentLimit => currentLimit + STUDENT_PAGE_SIZE)}>Tampilkan {Math.min(STUDENT_PAGE_SIZE, rows.length - limit)} lagi</button>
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
      {filterOpen &&       <StudentFilterDialog filters={filters} setFilters={setFilters} all={all} count={rows.length} onClose={() => setFilterOpen(false)} />}
      {importOpen &&       <StudentImportDialog existingStudents={all} onClose={() => setImportOpen(false)} onDone={load} />}
    </>
  );
}

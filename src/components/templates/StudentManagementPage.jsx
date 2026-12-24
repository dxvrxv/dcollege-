'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { DataTablePage } from '@/components/templates/DataTablePage';
import { StudentImportDialog } from '@/components/templates/StudentImportDialog';
import { StudentDetail } from '@/components/templates/StudentDetail';
import { StudentForm } from '@/components/templates/StudentForm';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { STUDENT_TABLE, hasStudentDraft } from '@/lib/shared/constants';
import { indonesianCollator, getStudentGradeLevel, normalizeSearchText } from '@/lib/shared/format';
import { exportStudentRowsToXlsx } from '@/lib/students/excel';
import { JAMBI_SCHOOL_NAMES } from '@/lib/schools/jambi';
import { showToast } from '@/lib/shared/feedback';

export function StudentManagementPage({ title, columns, searchKey }) {
  const [all, setAll] = useState([]);
  const [rfidByStudent, setRfidByStudent] = useState({});
  const [rfidLoadError, setRfidLoadError] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [visibleStudents, setVisibleStudents] = useState([]);
  const [viewId, setViewId] = useState(null);
  const [editing, setEditing] = useState(null); // null, 'new', or a student record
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

  const tableData = useMemo(
    () => all.map(student => ({
      ...student,
      name: student.nama_lengkap || '',
      studentId: student.no_registrasi || '',
      grade: getStudentGradeLevel(student) || '',
    })),
    [all],
  );
  const updateVisibleStudents = useCallback(rows => setVisibleStudents(rows), []);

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
      <DataTablePage
        title={title}
        columns={columns}
        data={tableData}
        searchKey={searchKey}
        description={status === 'loading' ? 'Memuat data…' : `${all.length} students`}
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.' : undefined}
        emptyMessage="Belum ada pelajar."
        onVisibleData={updateVisibleStudents}
        onRowClick={student => setViewId(student.id)}
        headerActions={
          <>
            <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={load}><Icon name="refresh" /></button>
            <button type="button" className="btn ghost" onClick={() => setImportOpen(true)}><Icon name="up" />Impor Excel</button>
            <button type="button" className="btn ghost" onClick={() => exportStudentRowsToXlsx(visibleStudents)}><Icon name="down" />Unduh Excel</button>
            <button type="button" className="btn" data-draft={draftFlag ? '' : undefined} onClick={() => setEditing('new')}><Icon name="plus" />Tambah pelajar</button>
          </>
        }
        renderCell={(student, column) => {
          if (column.key === 'name') {
            return (
              <span className="block">
                <b>{student.name || '-'}</b>
                <small className="block text-slate-500">{[student.studentId, student.asal_sekolah].filter(Boolean).join(' · ')}</small>
              </span>
            );
          }
          if (column.key === 'grade') return student.grade ? <span className="pill">{student.grade}</span> : '-';
          if (column.key === 'rfid_uid') {
            const card = rfidByStudent[String(student.id)];
            return rfidLoadError
              ? <span className="muted">Tidak dapat dimuat</span>
              : card?.rfid_uid
                ? <><small>{card.rfid_uid}</small><small className={card.active ? 'pill ok' : 'pill bad'}>{card.active ? 'Aktif' : 'Nonaktif'}</small></>
                : <span className="muted">Belum terdaftar</span>;
          }
          return student[column.key] ?? '-';
        }}
      />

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
      {importOpen &&       <StudentImportDialog existingStudents={all} onClose={() => setImportOpen(false)} onDone={load} />}
    </>
  );
}

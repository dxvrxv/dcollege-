'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import { Autocomplete } from '@/components/ui/Autocomplete';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { DataPageTemplate } from '@/components/templates/DataPageTemplate';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { STUDENT_TABLE, hasStudentDraft, STUDENT_DRAFT_STORAGE_KEY, GRADE_LEVELS } from '@/lib/shared/constants';
import { requestConfirmation, showToast } from '@/lib/shared/feedback';
import { PEOPLE_OPTIONS, TEACHER_SUBJECTS } from '@/lib/people/config';
import { downloadPeopleTemplate, makePeoplePlan, parsePeopleSheet, exportPeopleXlsx } from '@/lib/people/excel';
import { loadXLSX } from '@/lib/shared/xlsx';
import { CHECK_IN_STATUS_LABELS, CHECK_OUT_STATUS_LABELS, ROLE_LABELS, addDaysToDate, formatAttendanceDuration, exportAttendanceXlsx, formatAttendanceDate, formatAttendanceTime, formatShiftTimeRange, getTodayDateString } from '@/lib/attendance';
import { attendanceColumns, absentAttendanceColumns } from '@/components/templates/columns/attendance-columns';
import { rfidCardColumns } from '@/components/templates/columns/rfid-card-columns';
import { shiftColumns } from '@/components/templates/columns/shift-columns';
import { createBlankStudentRecord, downloadStudentImportTemplate, createStudentImportPlan, mergeImportedStudentFees, parseStudentWorksheet, exportStudentRowsToXlsx } from '@/lib/students/excel';
import { indonesianCollator, getStudentGradeLevel, normalizeSearchText, formatDate, formatPhoneNumber, formatIndonesianCurrency, ensurePhoneNumberLeadingZero, formatNumericAmount, parseNumericAmount } from '@/lib/shared/format';
import { JAMBI_SCHOOL_NAMES } from '@/lib/schools/jambi';
import { STUDENT_FEE_CATEGORIES, STUDENT_OPTIONS, ADMISSION_TESTS } from '@/lib/students/config';
import { getStudentTestPlans, formatAdmissionTestPlan, getAdmissionTestsForGradeLevel, buildStudentDatabasePayload, normalizeAdmissionTestPlans, createEmptyAdmissionTestPlan, normalizeInstagramHandle, getProgramsForGradeLevel, getStudentSchemaErrorMessage } from '@/lib/students/helpers';


function ImportDialog({ role, title, people, onClose, onDone }) {
  const fileRef = useRef(null);
  const [parsed, setParsed] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const XLSX = await loadXLSX();
    if (!XLSX) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', codepage: 65001 });
      const result = parsePeopleSheet(XLSX, workbook, role);
      if (!result) return showToast('Judul kolom tidak dikenali. Gunakan template untuk melihat format yang benar.', 'err');
      if (result.noName) return showToast('Kolom “Nama lengkap” tidak ditemukan di file.', 'err');
      if (!result.items.length) return showToast('Tidak ada baris data di file.', 'err');
      setParsed(result);
      setFileName(file.name);
    } catch (error) {
      showToast(`File tidak bisa dibaca: ${error.message}`, 'err');
    }
  }

  async function importRows() {
    if (!parsed) return;
    const plan = makePeoplePlan(parsed, people);
    if (!plan.items.length) return showToast('Tidak ada baris valid untuk diimpor.', 'err');
    setBusy(true);
    setProgress(0);
    let completed = 0;
    try {
      const inserts = plan.items.filter(item => !item.existing);
      const updates = plan.items.filter(item => item.existing);
      for (let start = 0; start < inserts.length; start += 100) {
        const batch = inserts.slice(start, start + 100).map(({ record }) => ({
          ...record,
          role,
          active: record.active ?? true,
        }));
        const { error } = await supabaseClient.from('users').insert(batch);
        if (error) throw error;
        completed += batch.length;
        setProgress(completed);
      }
      for (let start = 0; start < updates.length; start += 10) {
        const batch = updates.slice(start, start + 10);
        const results = await Promise.all(batch.map(({ record, existing }) => supabaseClient.from('users').update(record).eq('id', existing.id)));
        const failed = results.find(result => result.error);
        completed += results.filter(result => !result.error).length;
        setProgress(completed);
        if (failed?.error) throw failed.error;
      }
      await onDone();
      showToast(`Impor selesai: ${inserts.length} ${title.toLowerCase()} baru, ${updates.length} diperbarui`);
      onClose();
    } catch (error) {
      if (completed) await onDone();
      showToast(`${completed} baris sudah diproses sebelum error. ${error.message}`, 'err');
    } finally {
      setBusy(false);
    }
  }

  const plan = parsed ? makePeoplePlan(parsed, people) : null;
  const input = <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={onFile} />;

  return (
    <Dialog className="dlg idlg" label={`Impor ${title.toLowerCase()} dari Excel`} backdrop locked={busy} onClose={onClose}>
      <header className="ih">
        <h2>{parsed ? 'Pratinjau impor' : `Impor ${title.toLowerCase()} dari Excel`}</h2>
        <button type="button" className="icon-btn" aria-label="Tutup" disabled={busy} onClick={onClose}><Icon name="x" /></button>
      </header>
      {!parsed ? (
        <>
          <div className="ib">
            <p>Pilih file <b>.xlsx</b>, <b>.xls</b>, atau <b>.csv</b>. Kolom Nama lengkap wajib diisi.</p>
            <p>Data dengan NIK atau email yang sudah ada akan diperbarui. Kolom kosong tidak menghapus data lama.</p>
          </div>
          <footer className="if">
            <button type="button" className="btn ghost" onClick={() => downloadPeopleTemplate(role)}><Icon name="down" size={16} />Unduh template</button>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Icon name="up" size={16} />Pilih file</button>
          </footer>
        </>
      ) : (
        <>
          <div className="ib">
            <small>{fileName}</small>
            <div className="chips">
              <span className="pill ok">{plan.items.filter(item => !item.existing).length} baru</span>
              <span className="pill">{plan.items.filter(item => item.existing).length} diperbarui</span>
              {plan.skipped.length > 0 && <span className="pill bad">{plan.skipped.length} dilewati</span>}
            </div>
            {plan.items.length > 0 && (
              <div className="pvw">
                <table className="pv">
                  <thead><tr><th>Nama</th><th>NIK / email</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {plan.items.slice(0, 6).map(item => (
                      <tr key={item.rowNo}>
                        <td>{item.record.nama}</td>
                        <td>{item.record.nomor_identitas || item.record.email || '-'}</td>
                        <td>{item.existing ? 'Perbarui' : 'Baru'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {plan.items.length > 6 && <small>…dan {plan.items.length - 6} baris lainnya</small>}
            {plan.ignored.length > 0 && <small>Kolom diabaikan: {plan.ignored.join(', ')}</small>}
            {plan.skipped.length > 0 && (
              <ul className="warn">
                {plan.skipped.slice(0, 30).map((warning, index) => <li key={index}>{warning}</li>)}
                {plan.skipped.length > 30 && <li>…dan {plan.skipped.length - 30} baris lainnya</li>}
              </ul>
            )}
            {parsed.items.some(item => item.warnings.length) && (
              <ul className="warn">
                {parsed.items.flatMap(item => item.warnings.map(warning => `Baris ${item.rowNo}: ${warning}`)).slice(0, 30).map((warning, index) => <li key={index}>{warning}</li>)}
              </ul>
            )}
          </div>
          <footer className="if">
            <button type="button" className="btn ghost" disabled={busy} onClick={() => fileRef.current?.click()}>Ganti file</button>
            <button type="button" className="btn" disabled={busy || !plan.items.length} onClick={importRows}>
              {busy ? `Mengimpor ${progress}/${plan.items.length}…` : `Impor ${plan.items.length} ${title.toLowerCase()}`}
            </button>
          </footer>
        </>
      )}
      {input}
    </Dialog>
  );
}

function PeopleDirectoryManager({ role, title, columns, searchKey, options }) {
  const [people, setPeople] = useState([]);
  const [status, setStatus] = useState('loading');
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const subjects = [...new Set([...TEACHER_SUBJECTS, ...(editing?.mata_pelajaran || [])])];

  const load = useCallback(async () => {
    setRefreshing(true);
    const response = role === 'school'
      ? await fetchAllRows(() =>
          supabaseClient
            .from(STUDENT_TABLE)
            .select('asal_sekolah')
            .not('asal_sekolah', 'is', null)
            .order('asal_sekolah'),
        )
      : role === 'subject'
        ? await fetchAllRows(() =>
            supabaseClient
              .from('users')
              .select('mata_pelajaran')
              .eq('role', 'pengajar')
              .order('nama'),
          )
        : await fetchAllRows(() =>
            supabaseClient
              .from('users')
              .select('*')
              .eq('role', role)
              .order('nama')
              .order('id'),
          );
    setRefreshing(false);
    if (response.error) {
      setStatus('error');
      showToast('Gagal memuat data: ' + response.error.message, 'err');
      return;
    }

    const rows = response.data || [];
    if (role === 'school') {
      setPeople([...new Set(rows.map(row => row.asal_sekolah?.trim()).filter(Boolean))]
        .map(name => ({ id: name, name })));
    } else if (role === 'subject') {
      setPeople([...new Set(rows.flatMap(row => row.mata_pelajaran || []).filter(Boolean))]
        .sort((first, second) => first.localeCompare(second))
        .map(name => ({ id: name, name })));
    } else {
      setPeople(rows);
    }
    setStatus('ready');
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const tableData = useMemo(
    () => people.map(person => ({
      ...person,
      name: person.name || person.nama || '',
      nik: person.nomor_identitas || '',
      position: person.posisi || '',
      unit: person.unit_kerja || '',
      subject: Array.isArray(person.mata_pelajaran) ? person.mata_pelajaran.join(', ') : '',
    })),
    [people],
  );
  const canManagePeople = role === 'pengajar' || role === 'karyawan';

  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const nama = String(form.get('nama') || '').trim();
    if (!nama) return showToast('Nama wajib diisi', 'err');
    const mataPelajaran = form.getAll('mata_pelajaran').map(String);
    const payload = {
      nama,
      role,
      active: form.get('active') === 'true',
      nomor_identitas: String(form.get('nomor_identitas') || '').trim() || null,
      jenis_kelamin: String(form.get('jenis_kelamin') || '').trim() || null,
      tanggal_lahir: String(form.get('tanggal_lahir') || '') || null,
      email: String(form.get('email') || '').trim().toLowerCase() || null,
      nomor_ponsel: String(form.get('nomor_ponsel') || '').trim() || null,
      alamat: String(form.get('alamat') || '').trim() || null,
      pendidikan_terakhir: String(form.get('pendidikan_terakhir') || '').trim() || null,
      tanggal_mulai: String(form.get('tanggal_mulai') || '') || null,
      ...(role === 'pengajar'
        ? {
            kode_pengajar: String(form.get('kode_pengajar') || '').trim() || null,
            mata_pelajaran: mataPelajaran,
          }
        : {
            posisi: String(form.get('posisi') || '').trim() || null,
            unit_kerja: String(form.get('unit_kerja') || '').trim() || null,
          }),
    };
    setSaving(true);
    const { error } = editing?.id
      ? await supabaseClient.from('users').update(payload).eq('id', editing.id)
      : await supabaseClient.from('users').insert(payload);
    setSaving(false);
    if (error) return showToast(error.message, 'err');
    showToast(editing?.id ? 'Perubahan disimpan' : `${title} ditambahkan`);
    setEditing(null);
    await load();
  }

  async function remove(person) {
    if (!(await requestConfirmation(`Hapus ${person.nama}? Data akan dinonaktifkan agar riwayat absensinya tetap tersimpan.`))) return;
    const { error } = await supabaseClient.from('users').update({ active: false }).eq('id', person.id);
    if (error) return showToast(error.message, 'err');
    setViewing(null);
    showToast(`${title} dinonaktifkan`);
    await load();
  }

  return (
    <>
      <DataPageTemplate
        title={title}
        columns={columns}
        data={tableData}
        searchKey={searchKey}
        description={status === 'loading' ? 'Memuat data…' : `${people.length} ${title.toLowerCase()}`}
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Data tidak bisa dimuat. Periksa koneksi dan jalankan migrasi supabase/people-schema.sql.' : undefined}
        refreshing={refreshing}
        onRefresh={load}
        onImport={canManagePeople ? () => setImportOpen(true) : undefined}
        onExport={canManagePeople ? rows => exportPeopleXlsx(rows, role) : undefined}
        onInsert={canManagePeople ? () => setEditing({}) : undefined}
        insertLabel={`Tambah ${title.toLowerCase()}`}
        options={options}
        onRowClick={canManagePeople ? row => {
          const selectedPerson = people.find(person => person.id === row.id);
          if (selectedPerson) setViewing(selectedPerson);
        } : undefined}
        emptyMessage={role === 'school' ? 'No schools have been added to student records yet.' : role === 'subject' ? 'No subjects have been assigned to teachers yet.' : `Belum ada ${title.toLowerCase()}.`}
      />

      {viewing && (
        <Dialog className="drawer" label={`Detail ${title.toLowerCase()}`} onClose={() => setViewing(null)}>
          <div className="df">
            <header className="dh">
              <div className="vh">
                <span className="av lg">{(viewing.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
                <div>
                  <h2>{viewing.nama || '-'}</h2>
                  <small>{title}</small>
                </div>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup" onClick={() => setViewing(null)}><Icon name="x" /></button>
            </header>
            <div className="db">
              <section className="vsec">
                <h3>Data {title.toLowerCase()}</h3>
                <dl className="kv">
                  {role === 'pengajar' && <div><dt>Kode pengajar</dt><dd>{viewing.kode_pengajar || <span className="muted">-</span>}</dd></div>}
                  <div><dt>NIK / nomor identitas</dt><dd>{viewing.nomor_identitas || <span className="muted">-</span>}</dd></div>
                  <div><dt>Jenis kelamin</dt><dd>{viewing.jenis_kelamin || <span className="muted">-</span>}</dd></div>
                  <div><dt>Tanggal lahir</dt><dd>{viewing.tanggal_lahir || <span className="muted">-</span>}</dd></div>
                  <div><dt>Email</dt><dd>{viewing.email || <span className="muted">-</span>}</dd></div>
                  <div><dt>No. ponsel</dt><dd>{viewing.nomor_ponsel || <span className="muted">-</span>}</dd></div>
                  <div><dt>Pendidikan terakhir</dt><dd>{viewing.pendidikan_terakhir || <span className="muted">-</span>}</dd></div>
                  <div><dt>Tanggal mulai bekerja</dt><dd>{viewing.tanggal_mulai || <span className="muted">-</span>}</dd></div>
                  <div><dt>Data kartu</dt><dd>{viewing.rfid_uid ? <>{viewing.rfid_uid} · {viewing.active ? 'Aktif' : 'Nonaktif'}</> : <span className="muted">Belum terdaftar</span>}</dd></div>
                  {role === 'pengajar' ? (
                    <div className="w"><dt>Mata pelajaran</dt><dd>{viewing.mata_pelajaran?.join(', ') || <span className="muted">-</span>}</dd></div>
                  ) : (
                    <>
                      <div><dt>Posisi / jabatan</dt><dd>{viewing.posisi || <span className="muted">-</span>}</dd></div>
                      <div><dt>Unit kerja</dt><dd>{viewing.unit_kerja || <span className="muted">-</span>}</dd></div>
                    </>
                  )}
                  <div className="w"><dt>Alamat</dt><dd>{viewing.alamat || <span className="muted">-</span>}</dd></div>
                  <div><dt>Status</dt><dd><span className={viewing.active ? 'pill ok' : 'pill bad'}>{viewing.active ? 'Aktif' : 'Tidak aktif'}</span></dd></div>
                </dl>
              </section>
            </div>
            <footer className="dfoot">
              <button type="button" className="btn ghost del" onClick={() => remove(viewing)}><Icon name="trash" size={16} />Hapus</button>
              <button type="button" className="btn" onClick={() => {
                const person = viewing;
                setViewing(null);
                setEditing(person);
              }}><Icon name="edit" size={16} />Edit</button>
            </footer>
          </div>
        </Dialog>
      )}

      {editing && (
        <Dialog className="drawer" label={`${editing.id ? 'Edit' : 'Tambah'} ${title.toLowerCase()}`} onClose={() => !saving && setEditing(null)}>
          <form className="df" onSubmit={submit} key={editing.id || 'new'}>
            <header className="dh">
              <h2>{editing.id ? 'Edit' : 'Tambah'} {title.toLowerCase()}</h2>
              <button type="button" className="icon-btn" aria-label="Tutup" disabled={saving} onClick={() => setEditing(null)}>
                <Icon name="x" />
              </button>
            </header>
            <div className="db">
              <div className="fg">
                <label>
                  Nama lengkap
                  <input name="nama" defaultValue={editing.nama || ''} required disabled={saving} autoFocus />
                </label>
                {role === 'pengajar' && (
                  <label>
                    Kode pengajar
                    <input name="kode_pengajar" defaultValue={editing.kode_pengajar || ''} disabled={saving} />
                  </label>
                )}
                <label>
                  NIK / nomor identitas
                  <input name="nomor_identitas" defaultValue={editing.nomor_identitas || ''} disabled={saving} />
                </label>
                <label>
                  Jenis kelamin
                  <select name="jenis_kelamin" defaultValue={editing.jenis_kelamin || ''} disabled={saving}>
                    <option value="">Pilih jenis kelamin</option>
                    {PEOPLE_OPTIONS.genderOptions.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>
                  Tanggal lahir
                  <input name="tanggal_lahir" type="date" defaultValue={String(editing.tanggal_lahir || '').slice(0, 10)} disabled={saving} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" defaultValue={editing.email || ''} placeholder="nama@email.com" disabled={saving} />
                </label>
                <label>
                  No. ponsel
                  <input name="nomor_ponsel" type="tel" defaultValue={editing.nomor_ponsel || ''} placeholder="08xx…" disabled={saving} />
                </label>
                <label>
                  Pendidikan terakhir
                  <select name="pendidikan_terakhir" defaultValue={editing.pendidikan_terakhir || ''} disabled={saving}>
                    <option value="">Pilih pendidikan</option>
                    {PEOPLE_OPTIONS.educationOptions.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>
                  Tanggal mulai bekerja
                  <input name="tanggal_mulai" type="date" defaultValue={String(editing.tanggal_mulai || '').slice(0, 10)} disabled={saving} />
                </label>
                <label>
                  Status
                  <select name="active" defaultValue={editing.id ? String(!!editing.active) : 'true'} disabled={saving}>
                    <option value="true">Aktif</option>
                    <option value="false">Tidak aktif</option>
                  </select>
                </label>
                <label className="full">
                  Alamat
                  <textarea name="alamat" rows={3} defaultValue={editing.alamat || ''} disabled={saving} />
                </label>
                {role === 'pengajar' ? (
                  <fieldset className="full subject-picker" disabled={saving} aria-describedby="subjects-hint">
                    <legend>Mata pelajaran yang diajar</legend>
                    <p id="subjects-hint" className="muted">Centang semua mata pelajaran yang diajar.</p>
                    <div className="subject-options">
                      {subjects.map(subject => (
                        <label key={subject}>
                          <input name="mata_pelajaran" type="checkbox" value={subject} defaultChecked={(editing.mata_pelajaran || []).includes(subject)} />
                          {subject}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <>
                    <label>
                      Posisi / jabatan
                      <input name="posisi" defaultValue={editing.posisi || ''} disabled={saving} />
                    </label>
                    <label>
                      Unit kerja
                      <input name="unit_kerja" defaultValue={editing.unit_kerja || ''} disabled={saving} />
                    </label>
                  </>
                )}
              </div>
            </div>
            <footer className="ff">
              <button type="button" className="btn ghost" disabled={saving} onClick={() => setEditing(null)}>Batal</button>
              <button type="submit" className="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
            </footer>
          </form>
        </Dialog>
      )}
      {importOpen && (
        <ImportDialog
          role={role}
          title={title}
          people={people}
          onClose={() => setImportOpen(false)}
          onDone={load}
        />
      )}
    </>
  );
}

function PeopleDataManager({ role, title, columns, searchKey, options }) {
  return <PeopleDirectoryManager role={role} title={title} columns={columns} searchKey={searchKey} options={options} />;
}

const Item = ({ label, value, isWide, children }) => {
  const content = children !== undefined ? children : value == null || String(value).trim() === '' ? null : String(value);
  return (
    <div className={isWide ? 'w' : undefined}>
      <dt>{label}</dt>
      <dd>{content || <span className="muted">-</span>}</dd>
    </div>
  );
};
const Sect = ({ title, children }) => (
  <section className="vsec">
    <h3>{title}</h3>
    {children}
  </section>
);
const formatStudentDate = value => {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return dateMatch ? formatDate(new Date(+dateMatch[1], dateMatch[2] - 1, +dateMatch[3])) : '';
};
const WhatsAppContactLink = ({ value }) => {
  const normalizedPhoneNumber = ensurePhoneNumberLeadingZero(value);
  return normalizedPhoneNumber ? (
    <a className="lnk" href={`https://wa.me/62${normalizedPhoneNumber.slice(1)}`} target="_blank" rel="noopener noreferrer" title="Hubungi lewat WhatsApp">{formatPhoneNumber(normalizedPhoneNumber)}</a>
  ) : null;
};

/* Student review screen; the only place with Edit and Delete actions. */
function StudentDetail({ studentRecord, rfid, rfidLoadError, onClose, onEdit, onDeleted }) {
  const gradeLevelLabel = getStudentGradeLevel(studentRecord);
  const feeDetails = studentRecord.rincian_biaya || {};
  const plans = getStudentTestPlans(studentRecord);
  const selectedProgramLabel = String(studentRecord.pilihan_program_bimbel || '').replace(/^LAINNYA:\s*/, 'Lainnya: ');
  const birthPlaceAndDate = [studentRecord.tempat_lahir, formatStudentDate(studentRecord.tanggal_lahir)].filter(Boolean).join(', ');
  const displayedFeeCategories = STUDENT_FEE_CATEGORIES.filter(([key]) => feeDetails[key]?.jumlah || feeDetails[key]?.keterangan);

  const renderParentFields = (parentRole, parentRoleLabel) => (
    <>
      <Item label={`Nama ${parentRoleLabel}`} value={studentRecord[`nama_${parentRole}`]} />
      <Item label={`Pekerjaan ${parentRoleLabel}`} value={studentRecord[`pekerjaan_${parentRole}`]} />
      <Item label={`Nomor ponsel ${parentRoleLabel}`}><WhatsAppContactLink value={studentRecord[`nomor_ponsel_${parentRole}`]} /></Item>
      <Item label={`Pendidikan terakhir ${parentRoleLabel}`} value={studentRecord[`pendidikan_terakhir_${parentRole}`]} />
    </>
  );

  async function deleteStudentRecord() {
    if (!(await requestConfirmation(`Hapus data ${studentRecord.nama_lengkap}? Data diarsipkan dan masih bisa dipulihkan oleh admin database.`))) return;
    const { error } = await supabaseClient.from(STUDENT_TABLE).update({ deleted_at: new Date().toISOString() }).eq('id', studentRecord.id);
    if (error) return showToast(error.message, 'err');
    showToast('Pelajar dihapus');
    onDeleted();
  }

  return (
    <Dialog className="drawer" label="Detail pelajar" onClose={onClose}>
      <div className="df">
        <header className="dh">
          <div className="vh">
            <span className="av lg">{(studentRecord.nama_lengkap || '?').trim().slice(0, 1).toUpperCase()}</span>
            <div>
              <h2>{studentRecord.nama_lengkap || '-'}</h2>
              <small>{[gradeLevelLabel, studentRecord.nama_kelas, selectedProgramLabel].filter(Boolean).join(' · ') || 'Belum ada program'}</small>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="db">
          <Sect title="Data pelajar">
            <dl className="kv">
              <Item label="Nama lengkap" value={studentRecord.nama_lengkap} />
              <Item label="Nama panggilan" value={studentRecord.nama_panggilan} />
              <Item label="Jenis kelamin" value={studentRecord.jenis_kelamin} />
              <Item label="Agama" value={studentRecord.agama} />
              <Item label="Tempat, tanggal lahir" value={birthPlaceAndDate} />
              <Item label="Tinggi / berat" value={[studentRecord.tinggi_badan && studentRecord.tinggi_badan + ' cm', studentRecord.berat_badan && studentRecord.berat_badan + ' kg'].filter(Boolean).join(' / ')} />
              <Item label="Asal sekolah" value={studentRecord.asal_sekolah} />
              <Item label="Kartu RFID" value={rfidLoadError ? 'Tidak dapat dimuat' : rfid?.rfid_uid ? `${rfid.rfid_uid} · ${rfid.active ? 'Aktif' : 'Nonaktif'}` : 'Belum terdaftar'} />
              <Item label="Nomor ponsel"><WhatsAppContactLink value={studentRecord.nomor_ponsel} /></Item>
              <Item label="Instagram">
                {studentRecord.instagram ? (
                  <a className="lnk" href={`https://instagram.com/${encodeURIComponent(String(studentRecord.instagram).replace(/^@/, ''))}`} target="_blank" rel="noopener noreferrer">{studentRecord.instagram}</a>
                ) : null}
              </Item>
              <Item label="Rekomendasi" value={studentRecord.rekomendasi} />
              <Item label="Alamat" value={studentRecord.alamat_siswa} isWide />
            </dl>
          </Sect>
          <Sect title="Orang tua">
            <dl className="kv">
              {renderParentFields('ayah', 'ayah')}
              {renderParentFields('ibu', 'ibu')}
              <Item label="Alamat orang tua" value={studentRecord.alamat_orangtua} isWide />
            </dl>
          </Sect>
          <Sect title="Program">
            <dl className="kv">
              <Item label="No. Registrasi" value={studentRecord.no_registrasi} />
              <Item label="Tanggal pendaftaran" value={formatDate(studentRecord.tanggal_pendaftaran, true)} />
              <Item label="Tingkat Kelas" value={gradeLevelLabel} />
              <Item label="Program" value={selectedProgramLabel} />
              <Item label="Keterangan program & fasilitas" value={studentRecord.keterangan_program_bimbel} isWide />
            </dl>
          </Sect>
          {plans.length > 0 && (
            <Sect title="Rencana tes">
              <dl className="kv">
                {plans.map((testPlan, index) => <Item key={index} label={`Rencana tes ${index + 1}`} value={formatAdmissionTestPlan(testPlan)} isWide />)}
              </dl>
            </Sect>
          )}
          <Sect title="Kelas & fasilitas">
            <dl className="kv">
              <Item label="Nama Kelas" value={studentRecord.nama_kelas} />
              <Item label="Fasilitas" isWide>
                <span className={'pill' + (studentRecord.sudah_fasilitas ? ' ok' : '')}>{studentRecord.sudah_fasilitas ? '✓ Sudah mendapatkan fasilitas' : 'Belum mendapatkan fasilitas'}</span>
              </Item>
            </dl>
          </Sect>
          <Sect title="Rincian biaya">
            <table className="bill">
              <tbody>
                {displayedFeeCategories.map(([key, label]) => (
                  <tr key={key}>
                    <td>{label}{feeDetails[key].keterangan ? <small>{feeDetails[key].keterangan}</small> : null}</td>
                    <td>{formatIndonesianCurrency(feeDetails[key].jumlah)}</td>
                  </tr>
                ))}
                <tr className="t"><td>Total</td><td>{formatIndonesianCurrency(feeDetails.total)}</td></tr>
              </tbody>
            </table>
          </Sect>
        </div>
        <footer className="dfoot">
          <button type="button" className="btn ghost del" onClick={deleteStudentRecord}><Icon name="trash" size={16} />Hapus</button>
          <button type="button" className="btn" onClick={onEdit}><Icon name="edit" size={16} />Edit</button>
        </footer>
      </div>
    </Dialog>
  );
}

const STUDENT_FORM_TABS = [['siswa', 'Pelajar'], ['ortu', 'Orang tua'], ['program', 'Program & biaya'], ['kelas', 'Kelas & fasilitas']];
const STUDENT_PHONE_FIELDS = ['nomor_ponsel', 'nomor_ponsel_ayah', 'nomor_ponsel_ibu'];

const getCurrentLocalDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

const createEmptyStudentFormValues = () => ({
  nama_lengkap: '', nama_panggilan: '', jenis_kelamin: '', agama: '', tempat_lahir: '', tanggal_lahir: '', tinggi_badan: '', berat_badan: '',
  asal_sekolah: '', nomor_ponsel: '', instagram: '', rekomendasi: '', alamat_siswa: '',
  nama_ayah: '', pekerjaan_ayah: '', nomor_ponsel_ayah: '', pendidikan_terakhir_ayah: '',
  nama_ibu: '', pekerjaan_ibu: '', nomor_ponsel_ibu: '', pendidikan_terakhir_ibu: '',
  alamat_orangtua: '',
  no_registrasi: '', tanggal_pendaftaran: '', tingkat_kelas: '', pilihan_program_bimbel: '', program_bimbel_lainnya: '',
  ...Object.fromEntries(STUDENT_FEE_CATEGORIES.flatMap(([k]) => [['biaya_' + k, ''], ['ket_biaya_' + k, '']])),
  keterangan_program_bimbel: '', nama_kelas: '', sudah_fasilitas: false,
});

/* Clear select values that are no longer available, matching the original form behavior. */
function normalizeStudentFormSelections(formValues) {
  const keepAvailableOption = (value, options) => (options.includes(value) ? value : '');
  formValues.jenis_kelamin = keepAvailableOption(formValues.jenis_kelamin, STUDENT_OPTIONS.genderOptions);
  formValues.agama = keepAvailableOption(formValues.agama, STUDENT_OPTIONS.religionOptions);
  formValues.pendidikan_terakhir_ayah = keepAvailableOption(formValues.pendidikan_terakhir_ayah, STUDENT_OPTIONS.educationOptions);
  formValues.pendidikan_terakhir_ibu = keepAvailableOption(formValues.pendidikan_terakhir_ibu, STUDENT_OPTIONS.educationOptions);
  formValues.tingkat_kelas = keepAvailableOption(formValues.tingkat_kelas, GRADE_LEVELS);
  return formValues;
}
/* Clear a test target when it is no longer valid for its selected test type. */
const normalizeAdmissionTestPlanForForm = testPlan => {
  const normalizedPlan = {
    ...createEmptyAdmissionTestPlan(),
    ...Object.fromEntries(Object.keys(createEmptyAdmissionTestPlan()).map(fieldName => [fieldName, testPlan?.[fieldName] || ''])),
  };
  if (!(ADMISSION_TESTS[normalizedPlan.jenis]?.[1] || []).includes(normalizedPlan.target)) normalizedPlan.target = '';
  return normalizedPlan;
};
/* Preserve an existing program as an extra option when it is no longer in the configured list. */
function getLegacyProgramOption(formValues) {
  const selectedProgram = formValues.pilihan_program_bimbel;
  return selectedProgram && !getProgramsForGradeLevel(formValues.tingkat_kelas).includes(selectedProgram) && !selectedProgram.startsWith('LAINNYA:')
    ? selectedProgram
    : '';
}
function normalizeProgramField(formValues) {
  const selectedProgram = formValues.pilihan_program_bimbel;
  if (selectedProgram.startsWith('LAINNYA:')) {
    formValues.program_bimbel_lainnya = selectedProgram.slice(8).trim();
    formValues.pilihan_program_bimbel = 'LAINNYA';
  }
  return formValues;
}

function createFormStateFromStudent(studentRecord) {
  const formValues = createEmptyStudentFormValues();
  for (const fieldName of Object.keys(formValues)) {
    if (fieldName !== 'sudah_fasilitas' && studentRecord[fieldName] != null) formValues[fieldName] = String(studentRecord[fieldName]);
  }
  formValues.sudah_fasilitas = !!studentRecord.sudah_fasilitas;
  formValues.tingkat_kelas = getStudentGradeLevel(studentRecord);
  formValues.tanggal_pendaftaran = String(studentRecord.tanggal_pendaftaran || '').slice(0, 16);
  formValues.tanggal_lahir = String(studentRecord.tanggal_lahir || '').slice(0, 10);
  STUDENT_PHONE_FIELDS.forEach(phoneField => (formValues[phoneField] = formatPhoneNumber(ensurePhoneNumberLeadingZero(studentRecord[phoneField]))));
  formValues.pilihan_program_bimbel = studentRecord.pilihan_program_bimbel || '';
  normalizeStudentFormSelections(formValues);
  normalizeProgramField(formValues);
  STUDENT_FEE_CATEGORIES.forEach(([k]) => {
    const feeDetails = studentRecord.rincian_biaya?.[k];
    formValues['biaya_' + k] = formatNumericAmount(feeDetails?.jumlah);
    formValues['ket_biaya_' + k] = feeDetails?.keterangan || '';
  });
  return {
    formValues,
    plans: getStudentTestPlans(studentRecord).map(normalizeAdmissionTestPlanForForm),
    legacy: getLegacyProgramOption(formValues),
  };
}

function createFormStateFromDraft(draftValues, defaultRegistrationDate) {
  const formValues = createEmptyStudentFormValues();
  formValues.tanggal_pendaftaran = defaultRegistrationDate;
  for (const fieldName of Object.keys(formValues)) {
    if (fieldName in draftValues) {
      formValues[fieldName] = fieldName === 'sudah_fasilitas' ? !!draftValues[fieldName] : String(draftValues[fieldName] ?? '');
    }
  }
  normalizeStudentFormSelections(formValues);
  normalizeProgramField(formValues);
  return {
    formValues,
    plans: (draftValues.__plans || []).map(normalizeAdmissionTestPlanForForm),
    legacy: getLegacyProgramOption(formValues),
  };
}

const readStudentDraft = () => {
  try {
    return JSON.parse(localStorage.getItem(STUDENT_DRAFT_STORAGE_KEY));
  } catch {
    return null;
  }
};

/* Format the amount as the user types while preserving the caret position. */
function CurrencyAmountInput({ value, onChange, ...rest }) {
  const inputRef = useRef(null);
  const caretPositionRef = useRef(null);
  useLayoutEffect(() => {
    if (caretPositionRef.current != null && inputRef.current && document.activeElement === inputRef.current) {
      inputRef.current.setSelectionRange(caretPositionRef.current, caretPositionRef.current);
    }
    caretPositionRef.current = null;
  });
  return (
    <input
      {...rest}
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="Rp 0"
      value={value}
      onChange={event => {
        const inputElement = event.target;
        const digitsBeforeCaret = inputElement.value.slice(0, inputElement.selectionStart).replace(/\D/g, '').length;
        const formattedAmount = formatNumericAmount(inputElement.value.replace(/\D/g, '').slice(0, 12));
        let nextCaretPosition = 0;
        let digitsCountedBeforeCaret = 0;
        for (; nextCaretPosition < formattedAmount.length && digitsCountedBeforeCaret < digitsBeforeCaret; nextCaretPosition++) {
          if (/\d/.test(formattedAmount[nextCaretPosition])) digitsCountedBeforeCaret++;
        }
        caretPositionRef.current = nextCaretPosition;
        onChange(formattedAmount);
      }}
    />
  );
}

/* A missing student record creates a new form with autosaved drafts; an existing record is edited. */
function StudentForm({ student, schools, classNameSuggestions, onClose, onSaved, onDraftChange }) {
  const isNew = !student;
  const studentId = student?.id ?? null;
  const [autoDate] = useState(getCurrentLocalDateTime);
  const [initializedFormState] = useState(() => {
    if (student) return createFormStateFromStudent(student);
    const savedDraft = readStudentDraft();
    return savedDraft
      ? { ...createFormStateFromDraft(savedDraft, autoDate), restored: true }
      : { formValues: { ...createEmptyStudentFormValues(), tanggal_pendaftaran: autoDate }, plans: [], legacy: '' };
  });
  const [formValues, setFormValues] = useState(initializedFormState.formValues);
  const [plans, setPlans] = useState(initializedFormState.plans);
  const [legacy, setLegacy] = useState(initializedFormState.legacy);
  const [tab, setTab] = useState('siswa');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (initializedFormState.restored) showToast('Draf sebelumnya dipulihkan');
    if (isNew) nameRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* Autosave new-student drafts on every change so they survive closing the drawer,
     reloading the page, or navigating away. Only canceling or saving successfully removes a draft. */
  useEffect(() => {
    if (!isNew) return;
    const draftValues = { ...formValues };
    const normalizedPlans = normalizeAdmissionTestPlans(plans);
    if (normalizedPlans.length) draftValues.__plans = normalizedPlans;
    if (draftValues.tanggal_pendaftaran === autoDate) delete draftValues.tanggal_pendaftaran;
    const hasFormContent = Object.values(draftValues).some(value => value !== '' && value !== false);
    try {
      hasFormContent
        ? localStorage.setItem(STUDENT_DRAFT_STORAGE_KEY, JSON.stringify(draftValues))
        : localStorage.removeItem(STUDENT_DRAFT_STORAGE_KEY);
    } catch {
      /* Keep the form usable when browser storage is full or unavailable. */
    }
    onDraftChange?.();
  }, [formValues, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearDraft = () => {
    try {
      localStorage.removeItem(STUDENT_DRAFT_STORAGE_KEY);
    } catch {}
    onDraftChange?.();
  };

  const updateFormField = (name, value) => setFormValues(previousFormValues => ({ ...previousFormValues, [name]: value }));
  const createFieldChangeHandler = fieldName => event => updateFormField(fieldName, event.target.value);
  const createPhoneChangeHandler = fieldName => event => updateFormField(fieldName, formatPhoneNumber(event.target.value));

  const gradeLevel = formValues.tingkat_kelas;
  const availableAdmissionTests = getAdmissionTestsForGradeLevel(gradeLevel);
  const availablePrograms = getProgramsForGradeLevel(gradeLevel);
  const usedAdmissionTestTypes = plans.map(admissionTestPlan => admissionTestPlan.jenis).filter(Boolean);
  const canAddPlan = availableAdmissionTests.some(admissionTestType => !usedAdmissionTestTypes.includes(admissionTestType));
  const total = STUDENT_FEE_CATEGORIES.reduce((sum, [feeCategory]) => sum + parseNumericAmount(formValues['biaya_' + feeCategory]), 0);

  /* When the grade changes, retain only compatible programs and admission test plans. */
  function handleGradeLevelChange(nextGradeLevel) {
    const normalizedPlans = normalizeAdmissionTestPlans(plans);
    const compatiblePlans = normalizedPlans
      .filter(admissionTestPlan => getAdmissionTestsForGradeLevel(nextGradeLevel).includes(admissionTestPlan.jenis))
      .map(normalizeAdmissionTestPlanForForm);
    const selectedProgram = formValues.pilihan_program_bimbel;
    setFormValues(previousFormValues => ({
      ...previousFormValues,
      tingkat_kelas: nextGradeLevel,
      pilihan_program_bimbel: getProgramsForGradeLevel(nextGradeLevel).includes(selectedProgram) ? selectedProgram : '',
    }));
    setLegacy('');
    setPlans(compatiblePlans);
    if (compatiblePlans.length < normalizedPlans.length) showToast('Rencana tes yang tidak sesuai tingkat kelas dihapus');
  }
  const updateAdmissionTestPlan = (planIndex, planChanges) =>
    setPlans(previousPlans =>
      previousPlans.map((admissionTestPlan, index) =>
        index === planIndex ? { ...admissionTestPlan, ...planChanges } : admissionTestPlan,
      ),
    );

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const databasePayload = buildStudentDatabasePayload(formValues, plans);
      const { error } = await (studentId != null
        ? supabaseClient.from(STUDENT_TABLE).update(databasePayload).eq('id', studentId)
        : supabaseClient.from(STUDENT_TABLE).insert(databasePayload));
      if (error) throw error;
      if (isNew) clearDraft();
      showToast(studentId != null ? 'Perubahan disimpan' : 'Pelajar ditambahkan');
      await onSaved(studentId);
    } catch (err) {
      showToast(getStudentSchemaErrorMessage(err), 'err');
      setSaving(false);
    }
  }

  const cancel = () => {
    if (isNew) clearDraft();
    onClose();
  };

  /* ---- Form field renderers ---- */
  const renderTextField = (fieldName, fieldLabel, fieldOptions = {}) => (
    <label className={fieldOptions.full ? 'full' : undefined}>
      {fieldLabel}{fieldOptions.req ? ' *' : ''}
      <input
        ref={fieldName === 'nama_lengkap' ? nameRef : undefined}
        name={fieldName}
        type={fieldOptions.type || 'text'}
        value={formValues[fieldName]}
        onChange={fieldOptions.type === 'tel' ? createPhoneChangeHandler(fieldName) : createFieldChangeHandler(fieldName)}
        required={fieldOptions.req}
        placeholder={fieldOptions.ph}
        min={fieldOptions.min}
        step={fieldOptions.step}
        inputMode={fieldOptions.type === 'tel' ? 'tel' : undefined}
      />
    </label>
  );
  const renderSelectField = (fieldName, fieldLabel, options, onChange) => (
    <label>
      {fieldLabel}
      <select name={fieldName} value={formValues[fieldName]} onChange={onChange || createFieldChangeHandler(fieldName)}>
        <option value="">Pilih</option>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
  const renderTextArea = (fieldName, fieldLabel) => (
    <label className="full">
      {fieldLabel}
      <textarea name={fieldName} rows={2} value={formValues[fieldName]} onChange={createFieldChangeHandler(fieldName)} />
    </label>
  );
  const renderParentFields = (parentRole, parentRoleLabel) => (
    <>
      {renderTextField(`nama_${parentRole}`, `Nama ${parentRoleLabel}`)}
      {renderTextField(`pekerjaan_${parentRole}`, `Pekerjaan ${parentRoleLabel}`)}
      {renderTextField(`nomor_ponsel_${parentRole}`, `Nomor ponsel ${parentRoleLabel}`, { type: 'tel', ph: '0812-3456-7890' })}
      {renderSelectField(`pendidikan_terakhir_${parentRole}`, `Pendidikan terakhir ${parentRoleLabel}`, STUDENT_OPTIONS.educationOptions)}
    </>
  );

  return (
    <Dialog className="drawer" onClose={onClose}>
      <form
        className="df"
        onSubmit={submit}
        onInvalid={event => {
          // Show the tab containing the invalid field before the browser moves focus to it.
          const invalidFieldTab = event.target.closest('[data-tab]')?.dataset.tab;
          if (invalidFieldTab) flushSync(() => setTab(invalidFieldTab));
        }}
      >
        <header className="dh">
          <h2>{isNew ? 'Tambah pelajar' : 'Edit pelajar'}</h2>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="tabs">
          {STUDENT_FORM_TABS.map(([tabId, tabLabel]) => (
            <button key={tabId} type="button" className={'tab' + (tab === tabId ? ' on' : '')} onClick={() => setTab(tabId)}>{tabLabel}</button>
          ))}
        </div>
        <div className="db">
          <div data-tab="siswa" hidden={tab !== 'siswa'}>
            <div className="fg">
              {renderTextField('nama_lengkap', 'Nama lengkap', { req: true, full: true })}
              {renderTextField('nama_panggilan', 'Nama panggilan')}
              {renderSelectField('jenis_kelamin', 'Jenis kelamin', STUDENT_OPTIONS.genderOptions)}
              {renderSelectField('agama', 'Agama', STUDENT_OPTIONS.religionOptions)}
              {renderTextField('tempat_lahir', 'Tempat lahir')}
              {renderTextField('tanggal_lahir', 'Tanggal lahir', { type: 'date' })}
              {renderTextField('tinggi_badan', 'Tinggi (cm)', { type: 'number', min: 1, step: 0.1 })}
              {renderTextField('berat_badan', 'Berat (kg)', { type: 'number', min: 1, step: 0.1 })}
              <label>
                Asal sekolah
                <Autocomplete name="asal_sekolah" value={formValues.asal_sekolah} onChange={schoolName => updateFormField('asal_sekolah', schoolName)} getList={() => schools} />
              </label>
              {renderTextField('nomor_ponsel', 'Nomor ponsel', { type: 'tel', ph: '0812-3456-7890' })}
              <label>
                Instagram
                <input
                  name="instagram"
                  value={formValues.instagram}
                  placeholder="@username"
                  onChange={createFieldChangeHandler('instagram')}
                  onBlur={event => {
                    try {
                      updateFormField('instagram', normalizeInstagramHandle(event.target.value));
                    } catch (err) {
                      showToast(err.message, 'err');
                    }
                  }}
                />
              </label>
              {renderTextField('rekomendasi', 'Rekomendasi')}
              {renderTextArea('alamat_siswa', 'Alamat')}
            </div>
          </div>

          <div data-tab="ortu" hidden={tab !== 'ortu'}>
            <div className="fg">
              {renderParentFields('ayah', 'ayah')}
              {renderParentFields('ibu', 'ibu')}
              {renderTextArea('alamat_orangtua', 'Alamat orang tua')}
            </div>
          </div>

          <div data-tab="program" hidden={tab !== 'program'}>
            <div className="fg">
              {renderTextField('no_registrasi', 'No. Registrasi')}
              {renderTextField('tanggal_pendaftaran', 'Tanggal pendaftaran', { type: 'datetime-local' })}
              {renderSelectField('tingkat_kelas', 'Tingkat Kelas', GRADE_LEVELS, event => handleGradeLevelChange(event.target.value))}
              <label>
                Program
                <select name="pilihan_program_bimbel" value={formValues.pilihan_program_bimbel} onChange={createFieldChangeHandler('pilihan_program_bimbel')}>
                  <option value="">Pilih</option>
                  {availablePrograms.map(programOption => <option key={programOption} value={programOption}>{programOption}</option>)}
                  {legacy && <option value={legacy}>{legacy} (di luar daftar)</option>}
                </select>
              </label>
              <label hidden={formValues.pilihan_program_bimbel !== 'LAINNYA'}>
                Nama program lainnya
                <input name="program_bimbel_lainnya" value={formValues.program_bimbel_lainnya} onChange={createFieldChangeHandler('program_bimbel_lainnya')} />
              </label>

              <div className="full sect" hidden={!availableAdmissionTests.length}>
                <h4>Rencana tes</h4>
                <div>
                  {plans.map((testPlan, planIndex) => {
                    const availableTests = testPlan.jenis && !availableAdmissionTests.includes(testPlan.jenis)
                      ? [...availableAdmissionTests, testPlan.jenis]
                      : availableAdmissionTests;
                    return (
                      <div className="plan" key={planIndex}>
                        <div className="plan-h">
                          <span>Rencana tes {planIndex + 1}</span>
                          <button type="button" className="icon-btn danger" title="Hapus rencana tes" aria-label="Hapus rencana tes" onClick={() => setPlans(previousPlans => previousPlans.filter((_, index) => index !== planIndex))}>
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                        <div className="fg">
                          <label>
                            Jenis tes
                            <select value={testPlan.jenis} onChange={event => updateAdmissionTestPlan(planIndex, { jenis: event.target.value, target: '' })}>
                              <option value="">Pilih jenis tes</option>
                              {availableTests.map(admissionTestType => (
                                <option key={admissionTestType} value={admissionTestType} disabled={admissionTestType !== testPlan.jenis && usedAdmissionTestTypes.includes(admissionTestType)}>{ADMISSION_TESTS[admissionTestType]?.[0] || admissionTestType}</option>
                              ))}
                            </select>
                          </label>
                          <label hidden={!testPlan.jenis || testPlan.jenis === 'PTN'}>
                            Tujuan
                            <select value={testPlan.target} onChange={event => updateAdmissionTestPlan(planIndex, { target: event.target.value })}>
                              <option value="">Pilih tujuan</option>
                              {(ADMISSION_TESTS[testPlan.jenis]?.[1] || []).map(testTarget => <option key={testTarget} value={testTarget}>{testTarget}</option>)}
                            </select>
                          </label>
                          <label hidden={!(testPlan.jenis && testPlan.jenis !== 'PTN' && testPlan.target === 'LAINNYA')}>
                            Lainnya (sebutkan)
                            <input value={testPlan.lainnya} onChange={event => updateAdmissionTestPlan(planIndex, { lainnya: event.target.value })} />
                          </label>
                          <label hidden={testPlan.jenis !== 'PTN'}>
                            PTN pilihan 1
                            <input value={testPlan.pilihan1} onChange={event => updateAdmissionTestPlan(planIndex, { pilihan1: event.target.value })} />
                          </label>
                          <label hidden={testPlan.jenis !== 'PTN'}>
                            PTN pilihan 2
                            <input value={testPlan.pilihan2} onChange={event => updateAdmissionTestPlan(planIndex, { pilihan2: event.target.value })} />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button type="button" className="btn ghost" hidden={!canAddPlan} onClick={() => setPlans(previousPlans => [...previousPlans, createEmptyAdmissionTestPlan()])}>
                  <Icon name="plus" size={16} />Tambah rencana tes
                </button>
              </div>

              <div className="full sect">
                <h4>Rincian biaya</h4>
                {STUDENT_FEE_CATEGORIES.map(([feeCategory, feeLabel]) => (
                  <div className="fee" key={feeCategory}>
                    <span>{feeLabel}</span>
                    <CurrencyAmountInput name={'biaya_' + feeCategory} value={formValues['biaya_' + feeCategory]} onChange={feeAmount => updateFormField('biaya_' + feeCategory, feeAmount)} />
                    <input name={'ket_biaya_' + feeCategory} placeholder="Keterangan" value={formValues['ket_biaya_' + feeCategory]} onChange={createFieldChangeHandler('ket_biaya_' + feeCategory)} />
                  </div>
                ))}
                <div className="fee total">
                  <span>Total</span>
                  <output>{formatIndonesianCurrency(total)}</output>
                </div>
              </div>
              {renderTextArea('keterangan_program_bimbel', 'Keterangan program & fasilitas')}
            </div>
          </div>

          <div data-tab="kelas" hidden={tab !== 'kelas'}>
            <div className="fg">
              <label className="full">
                Nama Kelas
                <Autocomplete name="nama_kelas" value={formValues.nama_kelas} onChange={className => updateFormField('nama_kelas', className)} getList={() => classNameSuggestions} />
              </label>
              <label className="chk full">
                <input name="sudah_fasilitas" type="checkbox" checked={formValues.sudah_fasilitas} onChange={event => updateFormField('sudah_fasilitas', event.target.checked)} />
                Sudah Mendapatkan Fasilitas
              </label>
            </div>
          </div>
        </div>
        <footer className="dfoot">
          <small className="hint" hidden={!isNew}>Draf tersimpan otomatis</small>
          <button type="button" className="btn ghost" onClick={cancel}>Batal</button>
          <button className="btn" disabled={saving}>Simpan</button>
        </footer>
      </form>
    </Dialog>
  );
}

const Head = ({ title, onClose, disabled }) => (
  <header className="ih">
    <h2>{title}</h2>
    <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose} disabled={disabled}><Icon name="x" /></button>
  </header>
);

/* Import Excel/CSV by selecting a file, reviewing its rows, and confirming the import.
   Existing students are matched by registration number; onDone reloads the student list. */
function StudentImportDialog({ existingStudents, onClose, onDone }) {
  const fileRef = useRef(null);
  const parsed = useRef(null);
  const partial = useRef(false);
  const [plan, setPlan] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [retry, setRetry] = useState(false);

  async function handleFileSelection(event) {
    const selectedFile = event.target.files[0];
    event.target.value = '';
    if (!selectedFile) return;
    const XLSX = await loadXLSX();
    if (!XLSX) return;
    try {
      const importResult = parseStudentWorksheet(XLSX, XLSX.read(await selectedFile.arrayBuffer(), { type: 'array', codepage: 65001 }));
      if (!importResult) return showToast('Judul kolom tidak dikenali. Unduh template untuk melihat format yang benar.', 'err');
      if (importResult.noName) return showToast('Kolom “Nama lengkap” tidak ditemukan di file.', 'err');
      if (!importResult.rows.length) return showToast('Tidak ada baris data di file.', 'err');
      parsed.current = importResult;
      partial.current = false;
      setRetry(false);
      setName(`${selectedFile.name} · ${importResult.rows.length} baris`);
      setPlan(createStudentImportPlan(importResult, existingStudents));
    } catch {
      showToast('File tidak bisa dibaca. Pastikan formatnya .xlsx, .xls, atau .csv.', 'err');
    }
  }

  async function runImport() {
    // Re-match after a partial attempt so inserted rows are updated rather than duplicated.
    const importPlan = partial.current ? createStudentImportPlan(parsed.current, existingStudents) : plan;
    if (importPlan !== plan) setPlan(importPlan);
    const { items } = importPlan;
    const newStudentRows = items.filter(item => !item.existing);
    const existingStudentRows = items.filter(item => item.existing);
    const currentLocalDateTime = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    let processedRowCount = 0;
    setBusy(true);
    setDone(0);
    try {
      for (let batchStart = 0; batchStart < newStudentRows.length; batchStart += 100) {
        // Insert new students in batches of 100.
        const batch = newStudentRows
          .slice(batchStart, batchStart + 100)
          .map(({ record, feeAmounts }) => ({
            ...createBlankStudentRecord(),
            ...record,
            rincian_biaya: mergeImportedStudentFees(feeAmounts),
            tanggal_pendaftaran: record.tanggal_pendaftaran || currentLocalDateTime,
          }));
        const { error } = await supabaseClient.from(STUDENT_TABLE).insert(batch);
        if (error) throw error;
        processedRowCount += batch.length;
        partial.current = true;
        setDone(processedRowCount);
      }
      for (let batchStart = 0; batchStart < existingStudentRows.length; batchStart += 10) {
        // Update existing students with populated spreadsheet fields only.
        await Promise.all(
          existingStudentRows.slice(batchStart, batchStart + 10).map(async ({ record, feeAmounts, existing }) => {
            const updatePayload = { ...record };
            if (Object.keys(feeAmounts).length) updatePayload.rincian_biaya = mergeImportedStudentFees(feeAmounts, existing);
            const { error } = await supabaseClient.from(STUDENT_TABLE).update(updatePayload).eq('id', existing.id);
            if (error) throw error;
            processedRowCount++;
            partial.current = true;
            setDone(processedRowCount);
          }),
        );
      }
      onClose();
      showToast(`Impor selesai: ${newStudentRows.length} pelajar baru, ${existingStudentRows.length} diperbarui`);
      await onDone();
    } catch (err) {
      setBusy(false);
      setRetry(true);
      showToast((processedRowCount ? `${processedRowCount} baris sudah masuk sebelum error. ` : '') + getStudentSchemaErrorMessage(err), 'err');
      if (processedRowCount) onDone();
    }
  }

  const input = <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={handleFileSelection} />;
  const pick = () => fileRef.current?.click();

  let body;
  if (!plan) {
    body = (
      <>
        <Head title="Impor dari Excel" onClose={onClose} />
        <div className="ib">
          <p>Pilih file <b>.xlsx</b>, <b>.xls</b>, atau <b>.csv</b>. Baris pertama berisi judul kolom; hanya <b>Nama lengkap</b> yang wajib diisi.</p>
          <p>Pelajar dengan <b>No. Registrasi</b> yang sudah ada akan <b>diperbarui</b> (hanya kolom yang terisi; kolom kosong tidak menghapus data). Selain itu ditambahkan sebagai pelajar baru.</p>
          <p className="muted">Rencana tes tidak ikut diimpor. File hasil “Unduh Excel” bisa langsung diimpor kembali.</p>
        </div>
        <footer className="if">
          <button type="button" className="btn ghost" onClick={downloadStudentImportTemplate}><Icon name="down" size={16} />Unduh template</button>
          <button type="button" className="btn" onClick={pick}><Icon name="up" size={16} />Pilih file</button>
        </footer>
      </>
    );
  } else {
    const { items, skipped, ignored } = plan;
    const newStudentCount = items.filter(item => !item.existing).length;
    const missingRegistrationNumberCount = items.filter(item => !item.record.no_registrasi).length;
    const warnings = [...skipped, ...items.flatMap(item => item.warnings.map(warning => `Baris ${item.rowNo}: ${warning}`))];
    body = (
      <>
        <Head title="Pratinjau impor" onClose={onClose} disabled={busy} />
        <div className="ib">
          <small>{name}</small>
          <div className="chips">
            <span className="pill ok">{newStudentCount} baru</span>
            <span className="pill">{items.length - newStudentCount} diperbarui</span>
            {skipped.length > 0 && <span className="pill bad">{skipped.length} dilewati</span>}
          </div>
          {items.length > 0 && (
            <div className="pvw">
              <table className="pv">
                <thead><tr><th>No. Reg</th><th>Nama</th><th>Kelas</th><th>Aksi</th></tr></thead>
                <tbody>
                  {items.slice(0, 6).map(item => (
                    <tr key={item.rowNo}>
                      <td>{item.record.no_registrasi ? <span className="reg">{item.record.no_registrasi}</span> : '-'}</td>
                      <td>{item.record.nama_lengkap}</td>
                      <td>{item.record.tingkat_kelas_label || '-'}</td>
                      <td>{item.existing ? 'Perbarui' : 'Baru'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {items.length > 6 && <small>…dan {items.length - 6} baris lainnya</small>}
          {missingRegistrationNumberCount > 0 && <small>{missingRegistrationNumberCount} baris tanpa No. Registrasi selalu ditambahkan sebagai pelajar baru.</small>}
          {ignored.length > 0 && <small>Kolom diabaikan: {ignored.join(', ')}</small>}
          {warnings.length > 0 && (
            <ul className="warn">
              {warnings.slice(0, 30).map((warning, index) => <li key={index}>{warning}</li>)}
              {warnings.length > 30 && <li>…dan {warnings.length - 30} catatan lainnya</li>}
            </ul>
          )}
        </div>
        <footer className="if">
          <button type="button" className="btn ghost" onClick={pick} disabled={busy}>Ganti file</button>
          <button type="button" className="btn" onClick={runImport} disabled={busy || !items.length}>
            {busy ? `Mengimpor ${done}/${items.length}…` : retry ? `Coba lagi (${items.length} pelajar)` : `Impor ${items.length} pelajar`}
          </button>
        </footer>
      </>
    );
  }

  return (
    <Dialog className="dlg idlg" label="Impor pelajar dari Excel" backdrop locked={busy} onClose={onClose}>
      {body}
      {input}
    </Dialog>
  );
}

function StudentDataManager({ title, columns, searchKey, options }) {
  const [all, setAll] = useState([]);
  const [rfidByStudent, setRfidByStudent] = useState({});
  const [rfidLoadError, setRfidLoadError] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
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
      <DataPageTemplate
        title={title}
        columns={columns}
        data={tableData}
        searchKey={searchKey}
        description={status === 'loading' ? 'Memuat data…' : `${all.length} students`}
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.' : undefined}
        emptyMessage="Belum ada pelajar."
        refreshing={refreshing}
        onRefresh={load}
        onImport={() => setImportOpen(true)}
        onExport={rows => exportStudentRowsToXlsx(rows)}
        onInsert={() => setEditing('new')}
        insertLabel="Tambah pelajar"
        insertAttributes={draftFlag ? { 'data-draft': '' } : undefined}
        options={options}
        onRowClick={student => setViewId(student.id)}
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

async function postEnrollment(body) {
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi login berakhir. Silakan masuk kembali.');
  const response = await fetch('/api/rfid/enrollment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Permintaan pendaftaran kartu gagal.');
  return result;
}

function RfidEnrollment({ onClose, onDone }) {
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState('');
  const [manualUid, setManualUid] = useState('');
  const [capturedUid, setCapturedUid] = useState('');
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const completing = useRef(false);
  const attemptedSession = useRef('');

  const loadPeople = useCallback(async () => {
    setLoading(true);
    const [students, staff] = await Promise.all([
      fetchAllRows(() => supabaseClient.from(STUDENT_TABLE).select('id,nama_lengkap,no_registrasi').is('deleted_at', null).order('nama_lengkap')),
      fetchAllRows(() => supabaseClient.from('users').select('id,nama,role,rfid_uid').in('role', ['pengajar', 'karyawan']).eq('active', true).order('nama')),
    ]);
    setLoading(false);
    const loadError = students.error || staff.error;
    if (loadError) {
      setError('Gagal memuat daftar orang: ' + loadError.message);
      return;
    }
    const candidates = [
      ...(students.data || []).map(student => ({
        key: `siswa:${student.id}`,
        role: 'siswa',
        id: student.id,
        name: student.nama_lengkap || 'Tanpa nama',
        detail: student.no_registrasi ? `No. registrasi ${student.no_registrasi}` : '',
      })),
      ...(staff.data || []).map(staffMember => ({
        key: `${staffMember.role}:${staffMember.id}`,
        role: staffMember.role,
        id: staffMember.id,
        name: staffMember.nama || 'Tanpa nama',
        detail: staffMember.rfid_uid ? `UID ${staffMember.rfid_uid}` : '',
      })),
    ];
    setPeople(candidates);
    setTarget(current => current || candidates[0]?.key || '');
  }, []);

  useEffect(() => {
    loadPeople();
  }, [loadPeople]);

  const selected = useMemo(() => people.find(person => person.key === target), [people, target]);

  const completeScannedUid = useCallback(async sessionId => {
    if (completing.current) return;
    completing.current = true;
    attemptedSession.current = sessionId;
    setBusy(true);
    setError('');
    try {
      const saved = await postEnrollment({ action: 'complete', session_id: sessionId });
      setStatus(`Kartu berhasil terdaftar untuk ${saved.user.nama}.`);
      setSession(null);
      setCapturedUid('');
      showToast('Kartu RFID berhasil ditambahkan');
      await onDone();
    } catch (saveError) {
      setError(saveError.message);
      setStatus('UID terbaca tetapi belum tersimpan.');
    } finally {
      completing.current = false;
      setBusy(false);
    }
  }, [onDone]);

  useEffect(() => {
    if (!session) return;
    const poll = async () => {
      try {
        const result = await postEnrollment({ action: 'status', session_id: session.id });
        setError('');
        if (result.status === 'completed') {
          setStatus('Kartu berhasil terdaftar.');
          setSession(null);
          showToast('Kartu RFID berhasil ditambahkan');
          await onDone();
        } else if (result.status === 'expired' || result.status === 'cancelled') {
          setStatus(result.status === 'expired' ? 'Waktu pendaftaran kartu habis.' : 'Pendaftaran kartu dibatalkan.');
          setSession(null);
        } else if (result.status === 'scanned' && !completing.current && attemptedSession.current !== session.id) {
          setCapturedUid(result.scanned_uid || '');
          setStatus('UID terbaca. Menyimpan ke data orang…');
          await completeScannedUid(session.id);
        } else if (result.status === 'pending') {
          setStatus('Sesi scan aktif. Tap kartu yang belum terdaftar pada reader ESP32.');
        }
      } catch (pollError) {
        setError(pollError.message);
      }
    };
    poll();
    const timer = setInterval(poll, 2500);
    return () => clearInterval(timer);
  }, [session, onDone, completeScannedUid]);

  async function assignManual(e) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await postEnrollment({
        action: 'assign',
        role: selected.role,
        person_id: selected.id,
        rfid_uid: manualUid,
      });
      showToast(`Kartu RFID terhubung ke ${selected.name}`);
      setManualUid('');
      setStatus('Kartu berhasil terdaftar.');
      await onDone();
    } catch (assignError) {
      setError(assignError.message);
    } finally {
      setBusy(false);
    }
  }

  async function startScan() {
    if (!selected) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const result = await postEnrollment({
        action: 'start',
        role: selected.role,
        person_id: selected.id,
      });
      setSession({ id: result.session_id, expires_at: result.expires_at });
      attemptedSession.current = '';
      setCapturedUid('');
      setStatus('Menunggu UID kartu yang belum terdaftar…');
    } catch (startError) {
      setError(startError.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelScan() {
    if (session) {
      try {
        await postEnrollment({ action: 'cancel', session_id: session.id });
      } catch (cancelError) {
        setError(cancelError.message);
      }
      setSession(null);
    }
    onClose();
  }

  return (
    <Dialog className="drawer" label="Tambah kartu RFID" onClose={cancelScan}>
      <div className="df">
        <header className="dh">
          <h2>Tambah kartu RFID</h2>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={cancelScan}><Icon name="x" /></button>
        </header>
        <div className="db rfid-drawer-body">
          <p className="muted">Pilih data Pelajar, Pengajar, atau Karyawan yang akan dihubungkan dengan kartu.</p>
          <label>
            Data orang
            <select value={target} onChange={event => setTarget(event.target.value)} disabled={loading || busy || !!session}>
              {people.map(person => (
                <option key={person.key} value={person.key}>
                  {person.role === 'siswa' ? 'Pelajar' : person.role === 'pengajar' ? 'Pengajar' : 'Karyawan'} · {person.name}{person.detail ? ` · ${person.detail}` : ''}
                </option>
              ))}
            </select>
          </label>
          {loading && <p className="muted">Memuat daftar orang…</p>}
          {!loading && !people.length && <p className="muted">Belum ada data orang yang bisa dipilih.</p>}

          <section className="rfid-method">
            <h3>Scan UID dengan reader ESP32</h3>
            <p className="muted">Klik Scan UID, lalu tap kartu yang belum terdaftar pada ESP32. Sesi berlaku selama 2 menit.</p>
            <button type="button" className="btn" onClick={startScan} disabled={!selected || busy || loading || !!session}>
              <Icon name="check" />{session ? 'Menunggu UID…' : 'Scan UID'}
            </button>
          </section>

          <form className="rfid-method" onSubmit={assignManual}>
            <h3>Masukkan UID secara manual</h3>
            <p className="muted">Ketik UID kartu (angka 0–9 dan huruf A–F), lalu simpan.</p>
            <label>
              UID kartu
              <input value={manualUid} onChange={event => setManualUid(event.target.value)} placeholder="Contoh: 04A1B2C3D4" disabled={!selected || busy || !!session} />
            </label>
            <button type="submit" className="btn ghost" disabled={!selected || !manualUid.trim() || busy || !!session}>
              {busy ? 'Menyimpan…' : 'Simpan UID'}
            </button>
          </form>

          {status && <p role="status">{status}</p>}
          {capturedUid && <p>UID terbaca: <b>{capturedUid}</b></p>}
          {error && <p className="rfid-error" role="alert">{error}</p>}
        </div>
        <footer className="dfoot">
          {session && capturedUid && error && (
            <button type="button" className="btn" disabled={busy} onClick={() => completeScannedUid(session.id)}>Coba simpan lagi</button>
          )}
          {session && <button type="button" className="btn ghost" disabled={busy} onClick={cancelScan}>Batalkan sesi</button>}
          <button type="button" className="btn ghost" onClick={cancelScan}>Tutup</button>
        </footer>
      </div>
    </Dialog>
  );
}

function normalizeUid(value) {
  return String(value || '').trim().replace(/[\s:-]/g, '').toUpperCase();
}

function RfidCards({ columns = rfidCardColumns, options, refreshToken, onChanged, onAdd }) {
  const [cards, setCards] = useState([]);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editingCard, setEditingCard] = useState(false);
  const [uidDraft, setUidDraft] = useState('');
  const [activeDraft, setActiveDraft] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data, error } = await fetchAllRows(() =>
      supabaseClient
        .from('users')
        .select('id,nama,role,rfid_uid,active')
        .not('rfid_uid', 'is', null)
        .neq('rfid_uid', '')
        .order('nama')
        .order('id'),
    );
    setRefreshing(false);
    if (error) {
      setStatus('error');
      showToast('Gagal memuat kartu RFID: ' + error.message, 'err');
      return;
    }
    setCards(data || []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const tableData = cards.map(card => ({
    ...card,
    name: card.nama || '',
    roleLabel: ROLE_LABELS[card.role] || card.role || '-',
    statusLabel: card.active ? 'Aktif' : 'Nonaktif',
  }));

  async function saveCard(card) {
    const normalizedUid = normalizeUid(uidDraft);
    if (!/^(?:[0-9A-F]{2}){2,16}$/.test(normalizedUid)) {
      showToast('UID harus berupa 4–32 digit heksadesimal.', 'err');
      return;
    }
    if (card.active && !activeDraft && !(await requestConfirmation(`Nonaktifkan kartu ${card.rfid_uid} untuk ${card.nama}? Pengguna ini tidak dapat melakukan absensi sampai diaktifkan kembali.`))) return;
    setBusyId(card.id);
    const { error } = await supabaseClient.from('users').update({ rfid_uid: normalizedUid, active: activeDraft }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      showToast(error.code === '23505' ? 'UID kartu sudah dipakai orang lain.' : error.message, 'err');
      return;
    }
    setSelected(null);
    setEditingCard(false);
    showToast('Data kartu diperbarui');
    await load();
    onChanged?.();
  }

  async function removeUid(card) {
    if (!(await requestConfirmation(`Hapus UID kartu ${card.rfid_uid} dari ${card.nama}? Data orang dan riwayat absensi tetap disimpan.`))) return;
    setBusyId(card.id);
    const { error } = await supabaseClient.from('users').update({ rfid_uid: null }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      showToast(error.message, 'err');
      return;
    }
    showToast('UID kartu dilepas');
    setSelected(null);
    setEditingCard(false);
    await load();
    onChanged?.();
  }

  function openCard(card) {
    setSelected(card);
    setEditingCard(false);
    setUidDraft(card.rfid_uid || '');
    setActiveDraft(!!card.active);
  }

  return (
    <>
      <DataPageTemplate
        title="Registered RFID cards"
        description="Disabling a card also disables attendance access. Removing a UID keeps the person and attendance history."
        columns={columns}
        data={tableData}
        searchKey="rfid_uid"
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Card data could not be loaded. Check your connection and refresh.' : undefined}
        emptyMessage={cards.length ? 'No cards match the search or filters.' : 'No RFID cards registered yet.'}
        refreshing={refreshing}
        onRefresh={load}
        onInsert={onAdd}
        insertLabel="Tambah kartu RFID"
        options={options}
        onRowClick={openCard}
        renderCell={(card, column) => {
          if (column.key === 'name') return <b>{card.name || '-'}</b>;
          if (column.key === 'roleLabel') return <span className="pill">{card.roleLabel}</span>;
          if (column.key === 'rfid_uid') return <small>{card.rfid_uid}</small>;
          if (column.key === 'statusLabel') return <span className={card.active ? 'pill ok' : 'pill bad'}>{card.statusLabel}</span>;
          return card[column.key] ?? '-';
        }}
      />
      {selected && (
        <Dialog
          className="drawer"
          label={`${editingCard ? 'Edit' : 'Detail'} kartu ${selected.nama}`}
          onClose={() => {
            if (!busyId) {
              setSelected(null);
              setEditingCard(false);
            }
          }}
        >
          <div className="df">
            <header className="dh">
              <div className="vh">
                <span className="av lg">{(selected.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
                <div>
                  <h2>{selected.nama || '-'}</h2>
                  <small>{ROLE_LABELS[selected.role] || selected.role}</small>
                </div>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup" disabled={!!busyId} onClick={() => {
                setSelected(null);
                setEditingCard(false);
              }}>
                <Icon name="x" />
              </button>
            </header>
            <div className="db">
              <section className="vsec">
                <h3>Data kartu</h3>
                {editingCard ? (
                  <form
                    className="fg"
                    onSubmit={event => {
                      event.preventDefault();
                      saveCard(selected);
                    }}
                  >
                    <label className="full">
                      UID Kartu
                      <input
                        value={uidDraft}
                        onChange={event => setUidDraft(event.target.value)}
                        disabled={busyId === selected.id}
                        autoFocus
                        required
                      />
                    </label>
                    <label className="full">
                      Status kartu
                      <select
                        value={activeDraft ? 'active' : 'inactive'}
                        onChange={event => setActiveDraft(event.target.value === 'active')}
                        disabled={busyId === selected.id}
                      >
                        <option value="active">Aktif</option>
                        <option value="inactive">Nonaktif</option>
                      </select>
                    </label>
                    <footer className="ff full">
                      <button type="button" className="btn ghost" disabled={!!busyId} onClick={() => setEditingCard(false)}>Batal</button>
                      <button type="submit" className="btn" disabled={!!busyId}>
                        {busyId === selected.id ? 'Menyimpan…' : 'Simpan'}
                      </button>
                    </footer>
                  </form>
                ) : (
                  <dl className="kv">
                    <div><dt>UID Kartu</dt><dd>{selected.rfid_uid || <span className="muted">-</span>}</dd></div>
                    <div><dt>Status kartu</dt><dd><span className={selected.active ? 'pill ok' : 'pill bad'}>{selected.active ? 'Aktif' : 'Nonaktif'}</span></dd></div>
                  </dl>
                )}
              </section>
            </div>
            {!editingCard && (
              <footer className="dfoot">
                <button type="button" className="btn ghost del" disabled={!!busyId} onClick={() => removeUid(selected)}>
                  <Icon name="trash" size={16} />Hapus
                </button>
                <button type="button" className="btn" onClick={() => setEditingCard(true)}><Icon name="edit" size={16} />Edit</button>
              </footer>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

function CardsDataManager({ columns, options }) {
  const [open, setOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  const refresh = () => setRefreshToken(value => value + 1);

  return (
    <>
      <RfidCards
        columns={columns}
        options={options}
        refreshToken={refreshToken}
        onChanged={refresh}
        onAdd={() => setOpen(true)}
      />

      {open && (
        <RfidEnrollment
          onClose={() => setOpen(false)}
          onDone={() => {
            refresh();
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

const SELECT =
  'id,user_id,shift_id,date,checkin_at,checkin_status,checkout_at,checkout_status,users(id,nama,role,rfid_uid),shifts(id,nama_shift,start_time,end_time)';
const ROLES = [['all', 'Semua'], ['siswa', 'Pelajar'], ['pengajar', 'Pengajar'], ['karyawan', 'Karyawan']];
const POLL_MS = 15_000; // Refresh automatically while viewing today's attendance.

const getCheckInPillClass = status => (status === 'late' ? 'pill warn' : 'pill ok');
const getCheckOutPillClass = status => (status === 'late' ? 'pill warn' : 'pill ok');
const getLastActivityTimestamp = record => new Date(record.checkout_at || record.checkin_at || 0).getTime();

function AttendanceReportDataManager({ columns = attendanceColumns, options }) {
  const searchParams = useSearchParams();
  const [date, setDate] = useState(''); // Set after mount to avoid a server/client date mismatch.
  const [records, setRecords] = useState([]);
  const [people, setPeople] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [tab, setTab] = useState('hadir'); // 'hadir' or 'belum'
  const [role, setRole] = useState('all');
  const requestSequence = useRef(0);

  useEffect(() => setDate(getTodayDateString()), []);
  useEffect(() => {
    const roleParam = searchParams.get('role');
    if (['siswa', 'pengajar', 'karyawan'].includes(roleParam)) setRole(roleParam);
  }, [searchParams]);
  const load = useCallback(
    async (silent = false) => {
      if (!date) return;
      const requestId = ++requestSequence.current;
      if (!silent) setRefreshing(true);
      const [attendanceResponse, activeUsersResponse, shiftsResponse] = await Promise.all([
        fetchAllRows(() => supabaseClient.from('attendances').select(SELECT).eq('date', date).order('checkin_at', { ascending: false }).order('id')),
        fetchAllRows(() => supabaseClient.from('users').select('id,nama,role,rfid_uid').eq('active', true).order('nama').order('id')),
        supabaseClient.from('shifts').select('id,nama_shift,start_time,end_time').order('start_time'),
      ]);
      if (requestId !== requestSequence.current) return; // A newer request has already started.
      setRefreshing(false);
      const loadError = attendanceResponse.error || activeUsersResponse.error || shiftsResponse.error;
      if (loadError) {
        if (!silent) showToast('Gagal memuat absensi: ' + loadError.message, 'err');
        setStatus(currentStatus => (currentStatus === 'ready' ? currentStatus : 'error'));
        return;
      }
      setRecords(attendanceResponse.data);
      setPeople(activeUsersResponse.data);
      setShifts(shiftsResponse.data || []);
      setUpdatedAt(new Date());
      setStatus('ready');
    },
    [date],
  );
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!date || date !== getTodayDateString()) return;
    const refreshInterval = setInterval(() => {
      if (!document.hidden) load(true);
    }, POLL_MS);
    return () => clearInterval(refreshInterval);
  }, [date, load]);

  const attendanceMetrics = useMemo(() => {
    const presentUserIds = new Set(records.map(record => record.user_id));
    return {
      stats: [
        ['Hadir', presentUserIds.size, 'orang sudah tap'],
        ['Tepat waktu', records.filter(record => record.checkin_status === 'ontime').length, 'check-in'],
        ['Terlambat', records.filter(record => record.checkin_status === 'late').length, 'check-in'],
        ['Belum pulang', records.filter(record => record.checkin_at && !record.checkout_at).length, 'belum tap pulang'],
        ['Belum hadir', people.filter(person => !presentUserIds.has(person.id)).length, 'pengguna aktif'],
      ],
      rows: records.slice().sort((firstRecord, secondRecord) => getLastActivityTimestamp(secondRecord) - getLastActivityTimestamp(firstRecord)),
      absent: people.filter(person => !presentUserIds.has(person.id)),
    };
  }, [records, people]);

  const isToday = date === getTodayDateString();
  const empty = status === 'ready' && !records.length && !people.length && !shifts.length;
  const initialFilters = role === 'all' ? {} : { roleLabel: [ROLE_LABELS[role]] };
  const attendanceRows = attendanceMetrics.rows.map(record => ({
    ...record,
    name: record.users?.nama || '',
    roleLabel: ROLE_LABELS[record.users?.role] || record.users?.role || '',
    shiftName: record.shifts?.nama_shift || '',
    shiftId: String(record.shift_id ?? ''),
    searchText: `${record.users?.nama || ''} ${record.users?.rfid_uid || ''}`,
    duration: formatAttendanceDuration(record.checkin_at, record.checkout_at) || '',
    rawRecord: record,
  }));
  const absentRows = attendanceMetrics.absent.map(person => ({
    ...person,
    name: person.nama || '',
    roleLabel: ROLE_LABELS[person.role] || person.role || '',
    uid: person.rfid_uid || '',
    searchText: `${person.nama || ''} ${person.rfid_uid || ''}`,
  }));

  return (
    <>
      <section className="stats" aria-label="Ringkasan absensi">
        {status === 'ready'
          ? attendanceMetrics.stats.map(([label, value, note]) => (
              <div className="card stat" key={label}>
                <span>{label}</span>
                <b>{value}</b>
                <small>{note}</small>
              </div>
            ))
          : status === 'loading' && [0, 1, 2, 3, 4].map(index => <div className="card skel" key={index} />)}
      </section>

      <div className="toolbar">
        <div className="att-date">
          <button type="button" className="icon-btn" aria-label="Hari sebelumnya" disabled={!date} onClick={() => setDate(addDaysToDate(date, -1))}><Icon name="left" /></button>
          <input type="date" aria-label="Tanggal" value={date} onChange={event => event.target.value && setDate(event.target.value)} />
          <button type="button" className="icon-btn" aria-label="Hari berikutnya" disabled={!date || isToday} onClick={() => setDate(addDaysToDate(date, 1))}><Icon name="right" /></button>
          {!isToday && <button type="button" className="btn ghost" onClick={() => setDate(getTodayDateString())}>Hari ini</button>}
        </div>
      </div>

      <div className="toolbar">
        <div className="seg" role="group" aria-label="Tampilan">
          <button type="button" className={tab === 'hadir' ? 'on' : undefined} aria-pressed={tab === 'hadir'} onClick={() => setTab('hadir')}>Sudah absen</button>
          <button type="button" className={tab === 'belum' ? 'on' : undefined} aria-pressed={tab === 'belum'} onClick={() => setTab('belum')}>Belum hadir</button>
        </div>
      </div>

      <DataPageTemplate
        title="Laporan Absensi"
        description={`${date ? formatAttendanceDate(date) : '…'}${updatedAt ? ` · diperbarui ${formatAttendanceTime(updatedAt.toISOString())}` : ''}`}
        key={role}
        initialFilters={initialFilters}
        columns={tab === 'hadir' ? columns : absentAttendanceColumns}
        data={tab === 'hadir' ? attendanceRows : absentRows}
        searchKey="searchText"
        filters={tab === 'hadir'
          ? [
              { key: 'roleLabel', label: 'Peran', options: ROLES.filter(([value]) => value !== 'all').map(([value, label]) => ({ value: ROLE_LABELS[value], label })) },
              { key: 'shiftId', label: 'Shift', options: shifts.map(shiftRecord => ({ value: String(shiftRecord.id), label: `${shiftRecord.nama_shift} (${formatShiftTimeRange(shiftRecord)})` })) },
            ]
          : [
              { key: 'roleLabel', label: 'Peran', options: ROLES.filter(([value]) => value !== 'all').map(([value, label]) => ({ value: ROLE_LABELS[value], label })) },
            ]}
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.' : undefined}
        emptyMessage={tab === 'hadir'
          ? empty
            ? 'Belum ada data. Jika tabel sudah berisi tetapi tidak muncul di sini, jalankan supabase/attendance-policies.sql di Supabase SQL Editor.'
            : records.length
              ? 'Tidak ada absensi yang cocok dengan filter.'
              : 'Belum ada yang absen pada tanggal ini.'
          : people.length
            ? 'Semua pengguna aktif sudah absen atau tidak ada yang cocok dengan filter.'
            : 'Belum ada pengguna aktif.'}
        refreshing={refreshing}
        onRefresh={() => load()}
        options={options}
        onExport={tab === 'hadir'
          ? rows => exportAttendanceXlsx(rows.map(row => row.rawRecord), date)
          : undefined}
        renderCell={(row, column) => {
          if (column.key === 'name') return <span className="block"><b>{row.name || '-'}</b><small className="block">{row.users?.rfid_uid || ''}</small></span>;
          if (column.key === 'roleLabel') return row.roleLabel ? <span className="pill">{row.roleLabel}</span> : '-';
          if (column.key === 'shiftName') return <span className="block">{row.shiftName || '-'}<small className="block">{formatShiftTimeRange(row.shifts)}</small></span>;
          if (column.key === 'checkin_at') return <span className="block"><b className="tm">{formatAttendanceTime(row.checkin_at) || '-'}</b>{row.checkin_status && <span className={getCheckInPillClass(row.checkin_status)}>{CHECK_IN_STATUS_LABELS[row.checkin_status]}</span>}</span>;
          if (column.key === 'checkout_at') return row.checkout_at
            ? <span className="block"><b className="tm">{formatAttendanceTime(row.checkout_at)}</b>{row.checkout_status && <span className={getCheckOutPillClass(row.checkout_status)}>{CHECK_OUT_STATUS_LABELS[row.checkout_status]}</span>}</span>
            : <span className="muted">Belum pulang</span>;
          if (column.key === 'duration') return row.duration || '-';
          if (column.key === 'uid') return <small>{row.uid}</small>;
          return row[column.key] ?? '-';
        }}
      />
    </>
  );
}

const EMPTY = { nama_shift: '', start_time: '07:00', end_time: '15:00', tolerance_minutes: 10 };

function ShiftDataManager({ columns = shiftColumns, options }) {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('loading');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    const { data, error } = await supabaseClient
      .from('shifts')
      .select('id,nama_shift,start_time,end_time,tolerance_minutes')
      .order('start_time');
    if (error) {
      setStatus('error');
      showToast('Gagal memuat shift: ' + error.message, 'err');
      return;
    }
    setRows(data || []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openForm(shiftRecord = null) {
    setEditingId(shiftRecord?.id || null);
    setForm(shiftRecord ? {
      nama_shift: shiftRecord.nama_shift || '',
      start_time: String(shiftRecord.start_time || '').slice(0, 5),
      end_time: String(shiftRecord.end_time || '').slice(0, 5),
      tolerance_minutes: shiftRecord.tolerance_minutes ?? 0,
    } : EMPTY);
    setFormOpen(true);
  }

  function editSelected() {
    const selectedShift = selected;
    setSelected(null);
    openForm(selectedShift);
  }

  function reset() {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY);
  }

  async function save(event) {
    event.preventDefault();
    const namaShift = form.nama_shift.trim();
    const tolerance = Number(form.tolerance_minutes);
    if (!namaShift) return showToast('Nama shift wajib diisi.', 'err');
    if (!form.start_time || !form.end_time) return showToast('Jam masuk dan pulang wajib diisi.', 'err');
    if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 180) {
      return showToast('Toleransi harus berupa angka 0–180 menit.', 'err');
    }

    setSaving(true);
    const payload = {
      nama_shift: namaShift,
      start_time: form.start_time,
      end_time: form.end_time,
      tolerance_minutes: tolerance,
    };
    const { error } = editingId
      ? await supabaseClient.from('shifts').update(payload).eq('id', editingId)
      : await supabaseClient.from('shifts').insert(payload);
    setSaving(false);
    if (error) {
      showToast(error.message, 'err');
      return;
    }
    showToast(editingId ? 'Shift diperbarui' : 'Shift ditambahkan');
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY);
    await load();
  }

  async function remove(shiftRecord) {
    if (!(await requestConfirmation(`Hapus shift ${shiftRecord.nama_shift}? Riwayat absensi yang sudah menggunakan shift ini tetap tersimpan.`))) return;
    const { error } = await supabaseClient.from('shifts').delete().eq('id', shiftRecord.id);
    if (error) {
      showToast(error.message, 'err');
      return;
    }
    setSelected(null);
    showToast('Shift dihapus');
    await load();
  }

  return (
    <>
      <DataPageTemplate
        title="Shift"
        description="Atur jam kerja dan toleransi keterlambatan untuk absensi."
        columns={columns}
        data={rows}
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Data shift tidak bisa dimuat.' : undefined}
        emptyMessage="Belum ada shift. Tambahkan shift pertama."
        refreshing={status === 'loading'}
        onRefresh={load}
        onInsert={() => openForm()}
        insertLabel="Tambah shift"
        options={options}
        onRowClick={setSelected}
        renderCell={(shiftRecord, column) => {
          if (column.key === 'nama_shift') return <b>{shiftRecord.nama_shift}</b>;
          if (column.key === 'start_time' || column.key === 'end_time') return String(shiftRecord[column.key] || '').slice(0, 5);
          if (column.key === 'tolerance_minutes') return `${shiftRecord.tolerance_minutes ?? 0} menit`;
          return shiftRecord[column.key] ?? '-';
        }}
      />

      {selected && (
        <Dialog className="drawer" label={`Detail shift ${selected.nama_shift}`} onClose={() => setSelected(null)}>
          <div className="df">
            <header className="dh">
              <div className="vh">
                <span className="av lg"><Icon name="cal" size={20} /></span>
                <div><h2>{selected.nama_shift}</h2><small>Shift absensi</small></div>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup" onClick={() => setSelected(null)}><Icon name="x" /></button>
            </header>
            <div className="db">
              <section className="vsec">
                <h3>Detail shift</h3>
                <dl className="kv">
                  <div><dt>Nama shift</dt><dd>{selected.nama_shift}</dd></div>
                  <div><dt>Jam masuk</dt><dd>{String(selected.start_time).slice(0, 5)}</dd></div>
                  <div><dt>Jam pulang</dt><dd>{String(selected.end_time).slice(0, 5)}</dd></div>
                  <div><dt>Toleransi terlambat</dt><dd>{selected.tolerance_minutes ?? 0} menit</dd></div>
                </dl>
              </section>
            </div>
            <footer className="dfoot">
              <button type="button" className="btn ghost del" onClick={() => remove(selected)}><Icon name="trash" size={16} />Hapus</button>
              <button type="button" className="btn" onClick={editSelected}><Icon name="edit" size={16} />Edit</button>
            </footer>
          </div>
        </Dialog>
      )}

      {formOpen && (
        <Dialog className="drawer" label={`${editingId ? 'Edit' : 'Tambah'} shift`} onClose={() => !saving && reset()}>
          <form className="df" onSubmit={save}>
            <header className="dh">
              <h2>{editingId ? 'Edit Shift' : 'Tambah Shift'}</h2>
              <button type="button" className="icon-btn" aria-label="Tutup" disabled={saving} onClick={reset}><Icon name="x" /></button>
            </header>
            <div className="db">
              <div className="shift-fields">
                <label>
                  Nama shift
                  <input value={form.nama_shift} onChange={event => setForm(current => ({ ...current, nama_shift: event.target.value }))} placeholder="Contoh: Pagi" disabled={saving} />
                </label>
                <div className="shift-time">
                  <label>
                    Jam masuk
                    <input type="time" value={form.start_time} onChange={event => setForm(current => ({ ...current, start_time: event.target.value }))} disabled={saving} />
                  </label>
                  <label>
                    Jam pulang
                    <input type="time" value={form.end_time} onChange={event => setForm(current => ({ ...current, end_time: event.target.value }))} disabled={saving} />
                  </label>
                </div>
                <label>
                  Toleransi terlambat
                  <div className="shift-suffix">
                    <input type="number" min="0" max="180" value={form.tolerance_minutes} onChange={event => setForm(current => ({ ...current, tolerance_minutes: event.target.value }))} disabled={saving} />
                    <span>menit</span>
                  </div>
                </label>
              </div>
            </div>
            <footer className="dfoot">
              <button type="button" className="btn ghost" disabled={saving} onClick={reset}>Batal</button>
              <button type="submit" className="btn" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function DataManager({ role, option, options, ...props }) {
  const pageOptions = options || option;
  if (role === 'karyawan' || role === 'pengajar' || role === 'school' || role === 'subject') {
    return <PeopleDataManager role={role} options={pageOptions} {...props} />;
  }
  if (role === 'student') {
    return <StudentDataManager options={pageOptions} {...props} />;
  }
  if (role === 'cards') {
    return <CardsDataManager options={pageOptions} {...props} />;
  }
  if (role === 'reports') {
    return <AttendanceReportDataManager options={pageOptions} {...props} />;
  }
  if (role === 'shifts') {
    return <ShiftDataManager options={pageOptions} {...props} />;
  }
  if (Array.isArray(props.data) && Array.isArray(props.columns)) {
    return <DataPageTemplate options={pageOptions} {...props} />;
  }
  throw new Error(`Unsupported DataManager role: ${String(role)}`);
}

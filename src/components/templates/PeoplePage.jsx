'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { DataTablePage } from '@/components/templates/DataTablePage';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { STUDENT_TABLE } from '@/lib/shared/constants';
import { requestConfirmation, showToast } from '@/lib/shared/feedback';
import { PEOPLE_OPTIONS, TEACHER_SUBJECTS } from '@/lib/people/config';
import { exportPeopleXlsx } from '@/lib/people/excel';
import { ImportDialog as PeopleImportDialog } from '@/components/templates/ImportDialog';
import { StudentManagementPage } from '@/components/templates/StudentManagementPage';

function PeopleDirectoryPage({ role, title, columns, searchKey }) {
  const [people, setPeople] = useState([]);
  const [status, setStatus] = useState('loading');
  const [visiblePeople, setVisiblePeople] = useState([]);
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
      position: person.posisi || '',
      unit: person.unit_kerja || '',
      subject: Array.isArray(person.mata_pelajaran) ? person.mata_pelajaran.join(', ') : '',
    })),
    [people],
  );
  const handleVisiblePeople = useCallback(rows => setVisiblePeople(rows), []);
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
      <DataTablePage
        title={title}
        columns={columns}
        data={tableData}
        searchKey={searchKey}
        description={status === 'loading' ? 'Memuat data…' : `${people.length} ${title.toLowerCase()}`}
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Data tidak bisa dimuat. Periksa koneksi dan jalankan migrasi supabase/people-schema.sql.' : undefined}
        emptyMessage={`Belum ada ${title.toLowerCase()}.`}
        onVisibleData={handleVisiblePeople}
        onRowClick={canManagePeople ? row => {
          const selectedPerson = people.find(person => person.id === row.id);
          if (selectedPerson) setViewing(selectedPerson);
        } : undefined}
        headerActions={canManagePeople ? (
          <>
            <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={load}>
              <Icon name="refresh" />
            </button>
            <button type="button" className="btn ghost" onClick={() => setImportOpen(true)}><Icon name="up" />Impor Excel</button>
            <button type="button" className="btn ghost" onClick={() => exportPeopleXlsx(visiblePeople, role)}><Icon name="down" />Unduh Excel</button>
            <button type="button" className="btn" onClick={() => setEditing({})}>
              <Icon name="plus" />Tambah {title.toLowerCase()}
            </button>
          </>
        ) : null}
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
        <PeopleImportDialog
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

export function PeoplePage({ role, title, columns, searchKey }) {
  if (role === 'student') {
    return <StudentManagementPage title={title} columns={columns} searchKey={searchKey} />;
  }

  return <PeopleDirectoryPage role={role} title={title} columns={columns} searchKey={searchKey} />;
}

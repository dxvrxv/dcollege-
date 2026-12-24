'use client';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { supabaseClient } from '@/lib/shared/supabase';
import { requestConfirmation, showToast } from '@/lib/shared/feedback';

const EMPTY = { nama_shift: '', start_time: '07:00', end_time: '15:00', tolerance_minutes: 10 };

export default function ShiftPage() {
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
      <div className="head">
        <div>
          <h1>Shift</h1>
          <p className="muted">Atur jam kerja dan toleransi keterlambatan untuk absensi.</p>
        </div>
        <button type="button" className="btn" onClick={() => openForm()}><Icon name="plus" />Tambah shift</button>
      </div>

      <section className="card tbl-wrap shift-table">
          <table className="tbl">
            <thead>
              <tr>
                <th>Nama Shift</th>
                <th>Jam Masuk</th>
                <th>Jam Pulang</th>
                <th>Toleransi</th>
              </tr>
            </thead>
            <tbody>
              {status === 'error' ? (
                <tr><td colSpan={4} className="empty">Data shift tidak bisa dimuat.</td></tr>
              ) : status === 'loading' ? (
                <tr><td colSpan={4} className="empty">Memuat shift…</td></tr>
              ) : rows.length ? (
                rows.map(shiftRecord => (
                  <tr
                    key={shiftRecord.id}
                    data-id={shiftRecord.id}
                    tabIndex={0}
                    onClick={() => setSelected(shiftRecord)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' && event.target === event.currentTarget) setSelected(shiftRecord);
                    }}
                  >
                    <td><b>{shiftRecord.nama_shift}</b></td>
                    <td>{String(shiftRecord.start_time).slice(0, 5)}</td>
                    <td>{String(shiftRecord.end_time).slice(0, 5)}</td>
                    <td>{shiftRecord.tolerance_minutes ?? 0} menit</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="empty">Belum ada shift. Tambahkan shift pertama.</td></tr>
              )}
            </tbody>
          </table>
      </section>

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

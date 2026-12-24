'use client';
import { useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { supabaseClient } from '@/lib/shared/supabase';
import { downloadPeopleTemplate, makePeoplePlan, parsePeopleSheet } from '@/lib/people/excel';
import { loadXLSX } from '@/lib/shared/xlsx';
import { showToast } from '@/lib/shared/feedback';

export default function PeopleImportDialog({ role, title, people, onClose, onDone }) {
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

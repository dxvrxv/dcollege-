'use client';
import { useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { supabaseClient } from '@/lib/shared/supabase';
import { STUDENT_TABLE } from '@/lib/shared/constants';
import {
  createBlankStudentRecord,
  downloadStudentImportTemplate,
  createStudentImportPlan,
  mergeImportedStudentFees,
  parseStudentWorksheet,
} from '@/lib/students/excel';
import { loadXLSX } from '@/lib/shared/xlsx';
import { getStudentSchemaErrorMessage } from '@/lib/students/helpers';
import { showToast } from '@/lib/shared/feedback';

const Head = ({ title, onClose, disabled }) => (
  <header className="ih">
    <h2>{title}</h2>
    <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose} disabled={disabled}><Icon name="x" /></button>
  </header>
);

/* Import Excel/CSV by selecting a file, reviewing its rows, and confirming the import.
   Existing students are matched by registration number; onDone reloads the student list. */
export default function ImportDialog({ existingStudents, onClose, onDone }) {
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

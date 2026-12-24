'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { STUDENT_TABLE } from '@/lib/shared/constants';
import { showToast } from '@/lib/shared/feedback';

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

export default function RfidEnrollment({ onClose, onDone }) {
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

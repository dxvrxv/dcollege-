'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { CHECK_IN_STATUS_LABELS, CHECK_OUT_STATUS_LABELS, ROLE_LABELS, addDaysToDate, formatAttendanceDuration, exportAttendanceXlsx, formatAttendanceDate, formatAttendanceTime, formatShiftTimeRange, getTodayDateString } from '@/lib/attendance';
import { showToast } from '@/lib/shared/feedback';

const SELECT =
  'id,user_id,shift_id,date,checkin_at,checkin_status,checkout_at,checkout_status,users(id,nama,role,rfid_uid),shifts(id,nama_shift,start_time,end_time)';
const ROLES = [['all', 'Semua'], ['siswa', 'Pelajar'], ['pengajar', 'Pengajar'], ['karyawan', 'Karyawan']];
const POLL_MS = 15_000; // Refresh automatically while viewing today's attendance.

const getCheckInPillClass = status => (status === 'late' ? 'pill warn' : 'pill ok');
const getCheckOutPillClass = status => (status === 'late' ? 'pill warn' : 'pill ok');
const getLastActivityTimestamp = record => new Date(record.checkout_at || record.checkin_at || 0).getTime();

export default function AttendancePage() {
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
  const [shift, setShift] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const requestSequence = useRef(0);

  useEffect(() => setDate(getTodayDateString()), []);
  useEffect(() => {
    const roleParam = searchParams.get('role');
    if (['siswa', 'pengajar', 'karyawan'].includes(roleParam)) setRole(roleParam);
  }, [searchParams]);
  useEffect(() => {
    const searchDebounceTimeout = setTimeout(() => setSearchQuery(searchInput), 200);
    return () => clearTimeout(searchDebounceTimeout);
  }, [searchInput]);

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
    const normalizedSearchQuery = searchQuery.trim().toLowerCase();
    const matchesPerson = person => (role === 'all' || person?.role === role) && (!normalizedSearchQuery || `${person?.nama ?? ''} ${person?.rfid_uid ?? ''}`.toLowerCase().includes(normalizedSearchQuery));
    return {
      stats: [
        ['Hadir', presentUserIds.size, 'orang sudah tap'],
        ['Tepat waktu', records.filter(record => record.checkin_status === 'ontime').length, 'check-in'],
        ['Terlambat', records.filter(record => record.checkin_status === 'late').length, 'check-in'],
        ['Belum pulang', records.filter(record => record.checkin_at && !record.checkout_at).length, 'belum tap pulang'],
        ['Belum hadir', people.filter(person => !presentUserIds.has(person.id)).length, 'pengguna aktif'],
      ],
      rows: records.filter(record => matchesPerson(record.users) && (shift === 'all' || record.shift_id === shift)).sort((firstRecord, secondRecord) => getLastActivityTimestamp(secondRecord) - getLastActivityTimestamp(firstRecord)),
      absent: people.filter(person => !presentUserIds.has(person.id) && matchesPerson(person)),
    };
  }, [records, people, role, shift, searchQuery]);

  const isToday = date === getTodayDateString();
  const empty = status === 'ready' && !records.length && !people.length && !shifts.length;
  const reset = () => {
    setSearchInput('');
    setSearchQuery('');
    setRole('all');
    setShift('all');
  };
  const filtered = searchInput || role !== 'all' || shift !== 'all';

  return (
    <>
      <div className="head">
        <div>
          <h1>Laporan Absensi</h1>
          <p className="muted">
            {date ? formatAttendanceDate(date) : '…'}
            {updatedAt ? ` · diperbarui ${formatAttendanceTime(updatedAt.toISOString())}` : ''}
          </p>
        </div>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={() => load()}><Icon name="refresh" /></button>
          <button type="button" className="btn ghost" onClick={() => exportAttendanceXlsx(attendanceMetrics.rows, date)}><Icon name="down" />Unduh Excel</button>
        </div>
      </div>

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
        <div className="search">
          <Icon name="search" />
          <input type="search" placeholder="Cari nama atau UID kartu…" aria-label="Cari" value={searchInput} onChange={event => setSearchInput(event.target.value)} />
        </div>
      </div>

      <div className="toolbar">
        <div className="seg" role="group" aria-label="Tampilan">
          <button type="button" className={tab === 'hadir' ? 'on' : undefined} aria-pressed={tab === 'hadir'} onClick={() => setTab('hadir')}>Sudah absen</button>
          <button type="button" className={tab === 'belum' ? 'on' : undefined} aria-pressed={tab === 'belum'} onClick={() => setTab('belum')}>Belum hadir</button>
        </div>
        <div className="seg" role="group" aria-label="Peran">
          {ROLES.map(([roleValue, roleLabel]) => (
            <button key={roleValue} type="button" className={role === roleValue ? 'on' : undefined} aria-pressed={role === roleValue} onClick={() => setRole(roleValue)}>{roleLabel}</button>
          ))}
        </div>
        {tab === 'hadir' && (
          <select className="att-shift" aria-label="Shift" value={shift} onChange={event => setShift(event.target.value)}>
            <option value="all">Semua shift</option>
            {shifts.map(shiftRecord => (
              <option key={shiftRecord.id} value={shiftRecord.id}>{shiftRecord.nama_shift} ({formatShiftTimeRange(shiftRecord)})</option>
            ))}
          </select>
        )}
        {filtered ? <button type="button" className="btn ghost" onClick={reset}>Reset</button> : null}
      </div>

      <div className="card tbl-wrap">
        {tab === 'hadir' ? (
          <table className="tbl att">
            <thead>
              <tr><th>Nama</th><th>Peran</th><th>Shift</th><th>Masuk</th><th>Pulang</th><th>Durasi</th></tr>
            </thead>
            <tbody>
              {status === 'error' ? (
                <tr><td colSpan={6} className="empty">Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
              ) : status === 'loading' ? (
                <tr><td colSpan={6} className="empty">Memuat data…</td></tr>
              ) : attendanceMetrics.rows.length ? (
                attendanceMetrics.rows.map(attendanceRecord => (
                  <tr key={attendanceRecord.id} data-id={attendanceRecord.id}>
                    <td className="c-name">
                      <b>{attendanceRecord.users?.nama || '-'}</b>
                      <small>{attendanceRecord.users?.rfid_uid || ''}</small>
                    </td>
                    <td className="c-kelas">{attendanceRecord.users?.role ? <span className="pill">{ROLE_LABELS[attendanceRecord.users.role] || attendanceRecord.users.role}</span> : '-'}</td>
                    <td className="c-nk">
                      {attendanceRecord.shifts?.nama_shift || '-'}
                      <small>{formatShiftTimeRange(attendanceRecord.shifts)}</small>
                    </td>
                    <td className="c-prog">
                      <span className="lbl">Masuk </span>
                      <b className="tm">{formatAttendanceTime(attendanceRecord.checkin_at) || '-'}</b>
                      {attendanceRecord.checkin_status && <span className={getCheckInPillClass(attendanceRecord.checkin_status)}>{CHECK_IN_STATUS_LABELS[attendanceRecord.checkin_status]}</span>}
                    </td>
                    <td className="c-prog">
                      <span className="lbl">Pulang </span>
                      {attendanceRecord.checkout_at ? (
                        <>
                          <b className="tm">{formatAttendanceTime(attendanceRecord.checkout_at)}</b>
                          {attendanceRecord.checkout_status && <span className={getCheckOutPillClass(attendanceRecord.checkout_status)}>{CHECK_OUT_STATUS_LABELS[attendanceRecord.checkout_status]}</span>}
                        </>
                      ) : (
                        <span className="muted">Belum pulang</span>
                      )}
                    </td>
                    <td className="c-nk">{formatAttendanceDuration(attendanceRecord.checkin_at, attendanceRecord.checkout_at) || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    {empty
                      ? 'Belum ada data. Jika tabel sudah berisi tetapi tidak muncul di sini, jalankan supabase/attendance-policies.sql di Supabase SQL Editor.'
                      : records.length
                        ? 'Tidak ada absensi yang cocok dengan filter.'
                        : 'Belum ada yang absen pada tanggal ini.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="tbl att">
            <thead>
              <tr><th>Nama</th><th>Peran</th><th>UID kartu</th></tr>
            </thead>
            <tbody>
              {status === 'error' ? (
                <tr><td colSpan={3} className="empty">Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
              ) : status === 'loading' ? (
                <tr><td colSpan={3} className="empty">Memuat data…</td></tr>
              ) : attendanceMetrics.absent.length ? (
                attendanceMetrics.absent.map(person => (
                  <tr key={person.id} data-id={person.id}>
                    <td className="c-name"><b>{person.nama}</b></td>
                    <td className="c-kelas"><span className="pill">{ROLE_LABELS[person.role] || person.role}</span></td>
                    <td className="c-nk"><small>{person.rfid_uid}</small></td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={3} className="empty">{people.length ? (filtered ? 'Tidak ada yang cocok dengan filter.' : 'Semua pengguna aktif sudah absen.') : 'Belum ada pengguna aktif.'}</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

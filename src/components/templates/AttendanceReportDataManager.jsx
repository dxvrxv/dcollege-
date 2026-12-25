'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { CHECK_IN_STATUS_LABELS, CHECK_OUT_STATUS_LABELS, ROLE_LABELS, addDaysToDate, formatAttendanceDuration, exportAttendanceXlsx, formatAttendanceDate, formatAttendanceTime, formatShiftTimeRange, getTodayDateString } from '@/lib/attendance';
import { showToast } from '@/lib/shared/feedback';
import { DataTable } from '@/components/templates/DataTable';
import { attendanceColumns, absentAttendanceColumns } from '@/components/templates/columns/attendance-columns';

const SELECT =
  'id,user_id,shift_id,date,checkin_at,checkin_status,checkout_at,checkout_status,users(id,nama,role,rfid_uid),shifts(id,nama_shift,start_time,end_time)';
const ROLES = [['all', 'Semua'], ['siswa', 'Pelajar'], ['pengajar', 'Pengajar'], ['karyawan', 'Karyawan']];
const POLL_MS = 15_000; // Refresh automatically while viewing today's attendance.

const getCheckInPillClass = status => (status === 'late' ? 'pill warn' : 'pill ok');
const getCheckOutPillClass = status => (status === 'late' ? 'pill warn' : 'pill ok');
const getLastActivityTimestamp = record => new Date(record.checkout_at || record.checkin_at || 0).getTime();

export function AttendanceReportDataManager({ columns = attendanceColumns }) {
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

      <DataTable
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

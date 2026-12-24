'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { GRADE_LEVELS, NAVIGATION_ITEMS, STUDENT_TABLE } from '@/lib/shared/constants';
import { formatDate, getStudentGradeLevel, formatIndonesianCurrency } from '@/lib/shared/format';
import { formatAttendanceTime, CHECK_IN_STATUS_LABELS, ROLE_LABELS, getTodayDateString } from '@/lib/attendance';
import { showToast } from '@/lib/shared/feedback';

const getYearMonthKey = date => date.getFullYear() * 12 + date.getMonth();
const countBy = (records, getKey) =>
  records.reduce((countsByKey, record) => {
    const key = getKey(record);
    if (key) countsByKey[key] = (countsByKey[key] || 0) + 1;
    return countsByKey;
  }, {});
const formatDashboardDate = (date, options) => date.toLocaleDateString('id-ID', options);

function HBars({ rows }) {
  const maximumCount = Math.max(...rows.map(row => row[1]), 1);
  if (!rows.length) return <p className="muted">Belum ada data.</p>;
  return rows.map(([label, count]) => (
    <div className="hb" key={label}>
      <span title={label}>{label}</span>
      <i><u style={{ width: `${(count / maximumCount) * 100}%` }} /></i>
      <b>{count}</b>
    </div>
  ));
}

/* Registration chart ranges: 30 days, 12 months, or the full registration history. */
function makeBuckets(mode, dates) {
  const currentDate = new Date();
  if (mode === 'day') {
    const dateList = Array.from({ length: 30 }, (_, index) => new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - 29 + index));
    const getDateKey = date => date.getFullYear() * 400 + date.getMonth() * 32 + date.getDate();
    return {
      keyOf: getDateKey,
      range: `${formatDashboardDate(dateList[0], { day: 'numeric', month: 'short' })} – ${formatDashboardDate(dateList[29], { day: 'numeric', month: 'short', year: 'numeric' })}`,
      items: dateList.map((date, index) => ({ key: getDateKey(date), label: index % 5 === 4 || index === 29 ? String(date.getDate()) : '', full: formatDashboardDate(date, { day: 'numeric', month: 'long', year: 'numeric' }) })),
    };
  }
  if (mode === 'month') {
    const monthList = Array.from({ length: 12 }, (_, index) => new Date(currentDate.getFullYear(), currentDate.getMonth() - 11 + index, 1));
    return {
      keyOf: date => getYearMonthKey(date),
      range: `${formatDashboardDate(monthList[0], { month: 'short', year: 'numeric' })} – ${formatDashboardDate(monthList[11], { month: 'short', year: 'numeric' })}`,
      items: monthList.map(date => ({ key: getYearMonthKey(date), label: formatDashboardDate(date, { month: 'short' }), full: formatDashboardDate(date, { month: 'long', year: 'numeric' }) })),
    };
  }
  const currentYear = currentDate.getFullYear();
  const firstYear = dates.reduce((earliestYear, date) => Math.min(earliestYear, date.getFullYear()), currentYear);
  return {
    keyOf: date => date.getFullYear(),
    range: firstYear === currentYear ? String(currentYear) : `${firstYear} – ${currentYear}`,
    items: Array.from({ length: currentYear - firstYear + 1 }, (_, index) => ({ key: firstYear + index, label: String(firstYear + index), full: String(firstYear + index) })),
  };
}

export function DashboardTemplate() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState(null);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [attendance, setAttendance] = useState(null);
  const [attendanceFailed, setAttendanceFailed] = useState(false);
  const [mode, setMode] = useState('month');
  const [today, setToday] = useState('');

  useEffect(() => {
    setToday(new Date(`${getTodayDateString()}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
    let alive = true;
    (async () => {
      const [students, roster, dailyAttendance] = await Promise.all([
        fetchAllRows(() =>
          supabaseClient
            .from(STUDENT_TABLE)
            .select('id,nama_lengkap,tingkat_kelas,tingkat_kelas_label,pilihan_program_bimbel,tanggal_pendaftaran,rincian_biaya,nomor_ponsel,nomor_ponsel_ayah,nomor_ponsel_ibu')
            .is('deleted_at', null)
            .order('id', { ascending: false }),
        ),
        fetchAllRows(() =>
          supabaseClient
            .from('users')
            .select('id,nama,role,active,kode_pengajar,posisi,unit_kerja,mata_pelajaran')
            .in('role', ['siswa', 'pengajar', 'karyawan'])
            .order('nama')
            .order('id'),
        ),
        fetchAllRows(() =>
          supabaseClient
            .from('attendances')
            .select('id,user_id,checkin_at,checkin_status,checkout_at,checkout_status,users(nama,role),shifts(nama_shift)')
            .eq('date', getTodayDateString())
            .order('checkin_at', { ascending: false })
            .order('id'),
        ),
      ]);
      if (!alive) return;
      if (students.error) {
        showToast('Gagal memuat ringkasan pelajar: ' + students.error.message, 'err');
        setFailed(true);
      } else {
        setData(students.data);
      }
      if (roster.error) {
        showToast('Gagal memuat pengajar dan karyawan: ' + roster.error.message, 'err');
        setPeopleFailed(true);
      } else {
        setPeople(roster.data);
      }
      if (dailyAttendance.error) {
        showToast('Gagal memuat absensi hari ini: ' + dailyAttendance.error.message, 'err');
        setAttendanceFailed(true);
      } else {
        setAttendance(dailyAttendance.data);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const dashboardMetrics = useMemo(() => {
    if (!data) return null;
    const currentYearMonth = getYearMonthKey(new Date());
    const getRegistrationYearMonth = student => (student.tanggal_pendaftaran ? getYearMonthKey(new Date(student.tanggal_pendaftaran)) : null);
    const registrationsThisMonth = data.filter(student => getRegistrationYearMonth(student) === currentYearMonth).length;
    const registrationsLastMonth = data.filter(student => getRegistrationYearMonth(student) === currentYearMonth - 1).length;
    const monthlyRegistrationDifference = registrationsThisMonth - registrationsLastMonth;
    const registrations = data
      .filter(student => student.tanggal_pendaftaran && !isNaN(new Date(student.tanggal_pendaftaran)))
      .map(student => ({ date: new Date(student.tanggal_pendaftaran), amount: Number(student.rincian_biaya?.total) || 0 }));
    const registrationDates = registrations.map(registration => registration.date);
    const studentsByGradeLevel = countBy(data, getStudentGradeLevel);
    const compareRegistrationDates = (firstStudent, secondStudent) =>
      new Date(secondStudent.tanggal_pendaftaran || 0) - new Date(firstStudent.tanggal_pendaftaran || 0) ||
      secondStudent.id - firstStudent.id;
    return {
      stats: [
        ['Pelajar aktif', data.length, 'belum diarsipkan'],
        ['Pendaftar bulan ini', registrationsThisMonth, `${monthlyRegistrationDifference >= 0 ? '+' : ''}${monthlyRegistrationDifference} dari bulan lalu`],
        ['Total biaya', formatIndonesianCurrency(data.reduce((total, student) => total + (student.rincian_biaya?.total || 0), 0)), 'dari semua rincian biaya'],
        ['Tanpa kontak', data.filter(student => !student.nomor_ponsel && !student.nomor_ponsel_ayah && !student.nomor_ponsel_ibu).length, 'belum ada nomor ponsel'],
      ],
      dates: registrationDates,
      registrations,
      kelasRows: [...GRADE_LEVELS, ...Object.keys(studentsByGradeLevel).filter(gradeLevel => !GRADE_LEVELS.includes(gradeLevel))].filter(gradeLevel => studentsByGradeLevel[gradeLevel]).map(gradeLevel => [gradeLevel, studentsByGradeLevel[gradeLevel]]),
      progRows: Object.entries(countBy(data, student => student.pilihan_program_bimbel)).sort((firstProgram, secondProgram) => secondProgram[1] - firstProgram[1]).slice(0, 6),
      recent: [...data].sort(compareRegistrationDates).slice(0, 6),
    };
  }, [data]);

  const chart = useMemo(() => {
    if (!dashboardMetrics) return null;
    const buckets = makeBuckets(mode, dashboardMetrics.dates);
    const bucketsByKey = new Map(buckets.items.map(bucket => [bucket.key, { ...bucket, registrationCount: 0, income: 0 }]));
    dashboardMetrics.registrations.forEach(registration => {
      const bucket = bucketsByKey.get(buckets.keyOf(registration.date));
      if (bucket) {
        bucket.registrationCount++;
        bucket.income += registration.amount;
      }
    });
    const bars = [...bucketsByKey.values()];
    return {
      bars,
      max: Math.max(...bars.map(bucket => bucket.registrationCount), 1),
      total: bars.reduce((total, bucket) => total + bucket.registrationCount, 0),
      income: bars.reduce((totalIncome, bucket) => totalIncome + bucket.income, 0),
      range: buckets.range,
    };
  }, [dashboardMetrics, mode]);

  const activePeople = people?.filter(person => person.active) || [];
  const teachingStaff = activePeople.filter(person => person.role === 'pengajar');
  const employees = activePeople.filter(person => person.role === 'karyawan');
  const activeIds = new Set(activePeople.map(person => person.id));
  const presentIds = new Set((attendance || []).filter(record => activeIds.has(record.user_id)).map(record => record.user_id));
  const presentCount = presentIds.size;
  const lateCount = attendance?.filter(record => record.checkin_status === 'late').length;
  const absentCount = people ? Math.max(activePeople.length - presentCount, 0) : null;

  return (
    <>
      <div className="head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{today}</p>
        </div>
      </div>

      <section className="mods" aria-label="Modul">
        {NAVIGATION_ITEMS.filter(navigationItem => navigationItem.id !== 'dashboard').map(navigationItem => {
          const inner = (
            <>
              <span className="ic"><Icon name={navigationItem.icon} size={20} /></span>
              <b>{navigationItem.label}</b>
              <p>{navigationItem.desc || ''}</p>
              <span>{navigationItem.href ? (navigationItem.id === 'data' && data ? `${data.length} pelajar` : '') : 'Segera hadir'}</span>
            </>
          );
          return navigationItem.href ? (
            <Link key={navigationItem.id} href={navigationItem.href} className="card mod">{inner}</Link>
          ) : (
            <div key={navigationItem.id} className="card mod soon">{inner}</div>
          );
        })}
      </section>

      <section className="stats" aria-label="Ringkasan">
        {dashboardMetrics
          ? dashboardMetrics.stats.map(([label, value, note]) => (
              <div className="card stat" key={label}>
                <span>{label}</span>
                <b>{value}</b>
                <small>{note}</small>
              </div>
            ))
          : !failed && [0, 1, 2, 3].map(index => <div className="card skel" key={index} />)}
        {people
          ? [
              ['Pengajar aktif', teachingStaff.length, `${people.filter(person => person.role === 'pengajar' && !person.active).length} nonaktif`],
              ['Karyawan aktif', employees.length, `${people.filter(person => person.role === 'karyawan' && !person.active).length} nonaktif`],
            ].map(([label, value, note]) => (
              <div className="card stat" key={label}>
                <span>{label}</span><b>{value}</b><small>{note}</small>
              </div>
            ))
          : !peopleFailed && [0, 1].map(index => <div className="card skel" key={`people-${index}`} />)}
        {attendance
          ? [
              ['Hadir hari ini', presentCount, `${attendance.length} catatan absensi`],
              ['Belum hadir', absentCount, 'pengguna aktif'],
              ['Terlambat', lateCount, 'check-in hari ini'],
            ].map(([label, value, note]) => (
              <div className="card stat" key={label}>
                <span>{label}</span><b>{value}</b><small>{note}</small>
              </div>
            ))
          : !attendanceFailed && [0, 1, 2].map(index => <div className="card skel" key={`attendance-${index}`} />)}
      </section>

      <section className="panels">
        <div className="card chart">
          <div className="ch">
            <div>
              <h2>Pendaftaran &amp; Pendapatan</h2>
              <small>{chart ? `${chart.range} · ${chart.total} pendaftar · ${formatIndonesianCurrency(chart.income)}` : ''}</small>
            </div>
            <div className="seg" role="group" aria-label="Rentang waktu grafik">
              {[['day', 'Hari'], ['month', 'Bulan'], ['year', 'Tahun']].map(([rangeMode, label]) => (
                <button key={rangeMode} type="button" className={mode === rangeMode ? 'on' : undefined} aria-pressed={mode === rangeMode} onClick={() => setMode(rangeMode)}>{label}</button>
              ))}
            </div>
          </div>
          <div className={'vb' + (mode === 'day' ? ' dense' : '')}>
            {chart?.bars.map(bar => (
              <div key={bar.key} title={`${bar.full}: ${bar.registrationCount} pendaftar · Pendapatan ${formatIndonesianCurrency(bar.income)}`}>
                <i>
                  {bar.registrationCount || mode !== 'day' ? <b>{bar.registrationCount}</b> : null}
                  <u style={{ height: `${(bar.registrationCount / chart.max) * 82}%` }} />
                </i>
                <span>{bar.label || '\u00a0'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Pendaftar terbaru</h2>
          <div>
            {dashboardMetrics?.recent.length ? (
              dashboardMetrics.recent.map(student => (
                <Link className="li" key={student.id} href={`/siswa?id=${student.id}`}>
                  <span className="av">{(student.nama_lengkap || '?').trim().slice(0, 1).toUpperCase()}</span>
                  <div>
                    <b>{student.nama_lengkap || '-'}</b>
                    <small>{[getStudentGradeLevel(student), student.pilihan_program_bimbel].filter(Boolean).join(', ') || 'Belum ada program'}</small>
                  </div>
                  <small>{formatDate(student.tanggal_pendaftaran)}</small>
                </Link>
              ))
            ) : dashboardMetrics ? (
              <p className="muted">Belum ada pendaftar.</p>
            ) : null}
          </div>
        </div>

        <div className="card">
          <div className="ch">
            <div>
              <h2>Pengajar aktif</h2>
              <small>{people ? `${teachingStaff.length} orang` : peopleFailed ? 'Data tidak tersedia' : 'Memuat data…'}</small>
            </div>
            <Link className="btn ghost" href="/pengajar">Kelola</Link>
          </div>
          {teachingStaff.slice(0, 5).map(person => (
            <div className="li" key={person.id}>
              <span className="av">{(person.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
              <div><b>{person.nama || '-'}</b><small>{[person.kode_pengajar, ...(person.mata_pelajaran || [])].filter(Boolean).join(' · ') || 'Belum ada detail pengajar'}</small></div>
            </div>
          ))}
          {people && !teachingStaff.length && <p className="muted">Belum ada pengajar aktif.</p>}
          {people && teachingStaff.length > 5 && <Link className="more" href="/pengajar">Lihat semua pengajar</Link>}
        </div>

        <div className="card">
          <div className="ch">
            <div>
              <h2>Karyawan aktif</h2>
              <small>{people ? `${employees.length} orang` : peopleFailed ? 'Data tidak tersedia' : 'Memuat data…'}</small>
            </div>
            <Link className="btn ghost" href="/karyawan">Kelola</Link>
          </div>
          {employees.slice(0, 5).map(person => (
            <div className="li" key={person.id}>
              <span className="av">{(person.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
              <div><b>{person.nama || '-'}</b><small>{[person.posisi, person.unit_kerja].filter(Boolean).join(' · ') || 'Belum ada posisi atau unit kerja'}</small></div>
            </div>
          ))}
          {people && !employees.length && <p className="muted">Belum ada karyawan aktif.</p>}
          {people && employees.length > 5 && <Link className="more" href="/karyawan">Lihat semua karyawan</Link>}
        </div>

        <div className="card">
          <div className="ch">
            <div>
              <h2>Absensi hari ini</h2>
              <small>{attendance ? `${attendance.length} catatan` : attendanceFailed ? 'Data tidak tersedia' : 'Memuat data…'}</small>
            </div>
            <Link className="btn ghost" href="/absensi/laporan">Laporan</Link>
          </div>
          {attendance?.slice(0, 6).map(record => (
            <div className="li dash-attendance" key={record.id}>
              <span className="av">{(record.users?.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
              <div>
                <b>{record.users?.nama || '-'}</b>
                <small>{[ROLE_LABELS[record.users?.role] || record.users?.role, record.shifts?.nama_shift].filter(Boolean).join(' · ')}</small>
              </div>
              <div className="dash-attendance-times">
                <span>{formatAttendanceTime(record.checkin_at) || '-'}{record.checkin_status ? ` · ${CHECK_IN_STATUS_LABELS[record.checkin_status] || record.checkin_status}` : ''}</span>
                <small>{record.checkout_at ? `Pulang ${formatAttendanceTime(record.checkout_at)}` : 'Belum pulang'}</small>
              </div>
            </div>
          ))}
          {attendance && !attendance.length && <p className="muted">Belum ada absensi hari ini.</p>}
        </div>

        <div className="card">
          <h2>Pelajar per tingkat kelas</h2>
          <div>{dashboardMetrics && <HBars rows={dashboardMetrics.kelasRows} />}</div>
        </div>
        <div className="card">
          <h2>Pelajar per program</h2>
          <div>{dashboardMetrics && <HBars rows={dashboardMetrics.progRows} />}</div>
        </div>
      </section>
    </>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { DataTablePage } from '@/components/templates/DataTablePage';
import { fetchAllRows, supabaseClient } from '@/lib/shared/supabase';
import { STUDENT_TABLE } from '@/lib/shared/constants';
import { getStudentGradeLevel } from '@/lib/shared/format';
import { showToast } from '@/lib/shared/feedback';

export function PeoplePage({ title, columns, searchKey, role }) {
  const [data, setData] = useState([]);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;

    async function load() {
      setStatus('loading');
      const response = role === 'student'
        ? await fetchAllRows(() =>
            supabaseClient
              .from(STUDENT_TABLE)
              .select('*')
              .is('deleted_at', null)
              .order('nama_lengkap'),
          )
        : await fetchAllRows(() =>
            supabaseClient
              .from('users')
              .select('id,nama,email,role,kode_pengajar,mata_pelajaran')
              .eq('role', role)
              .order('nama')
              .order('id'),
          );

      if (!active) return;
      if (response.error) {
        setStatus('error');
        showToast(`Failed to load ${title.toLowerCase()}: ${response.error.message}`, 'err');
        return;
      }

      const rows = response.data || [];
      setData(
        role === 'student'
          ? rows.map(student => ({
              ...student,
              name: student.nama_lengkap || '',
              studentId: student.no_registrasi || '',
              grade: getStudentGradeLevel(student) || '',
            }))
          : rows.map(person => ({
              ...person,
              name: person.nama || '',
              subject: Array.isArray(person.mata_pelajaran) ? person.mata_pelajaran.join(', ') : '',
            })),
      );
      setStatus('ready');
    }

    load();
    return () => {
      active = false;
    };
  }, [role, title]);

  return (
    <>
      {status === 'loading' && <p className="px-6 pt-4 text-sm text-slate-600" role="status">Loading {title.toLowerCase()}...</p>}
      {status === 'error' && <p className="px-6 pt-4 text-sm text-red-700" role="alert">Unable to load {title.toLowerCase()}.</p>}
      <DataTablePage title={title} columns={columns} data={data} searchKey={searchKey} />
    </>
  );
}

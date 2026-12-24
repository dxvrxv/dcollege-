import AbsensiPage from './AbsensiPage';
import { Suspense } from 'react';

export const metadata = { title: 'Laporan Absensi' };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AbsensiPage />
    </Suspense>
  );
}

import { Suspense } from 'react';
import { ReportsPage } from '@/components/templates/ReportsPage';

export const metadata = { title: 'Laporan Absensi' };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ReportsPage />
    </Suspense>
  );
}

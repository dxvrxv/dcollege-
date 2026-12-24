import { Suspense } from 'react';
import { ReportsPage } from '@/components/templates/ReportsPage';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ReportsPage />
    </Suspense>
  );
}

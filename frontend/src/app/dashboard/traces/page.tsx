import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { TracesExplorer } from '@/features/traces/TracesExplorer';

export default function LiveTracesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <TracesExplorer />
    </Suspense>
  );
}

import { Skeleton } from '@/components/ui/skeleton';

export default function CallsLoading() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-3">
      <Skeleton className="h-7 w-28" />
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="p-3.5 rounded-xl border bg-card flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="w-11 h-11 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
      ))}
    </div>
  );
}

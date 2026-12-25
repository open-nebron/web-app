import { Skeleton } from '@/components/ui/skeleton';

export default function SavedPageLoading() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-4">
      <Skeleton className="h-7 w-28" />
      {[1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-40 w-full rounded-xl" />
      ))}
    </div>
  );
}

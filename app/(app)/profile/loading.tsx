import { Skeleton } from '@/components/ui/skeleton';

export default function ProfileLoading() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-5">
      <Skeleton className="h-44 w-full rounded-xl" />
      <div className="flex items-end gap-4 px-2 -mt-12">
        <Skeleton className="w-24 h-24 rounded-full border-4 border-background" />
        <div className="space-y-1.5 pb-1 flex-1">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <Skeleton className="h-9 w-28 rounded-md" />
      </div>
      <div className="flex gap-6 border-b pb-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
      </div>
      {[1, 2].map((i) => (
        <Skeleton key={i} className="h-40 w-full rounded-xl" />
      ))}
    </div>
  );
}

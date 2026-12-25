import { Skeleton } from '@/components/ui/skeleton';

export default function ChatLoading() {
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] w-full overflow-hidden bg-background">
      <div className="w-full md:w-80 lg:w-96 shrink-0 h-full border-r p-3 space-y-3">
        <div className="flex items-center justify-between px-1">
          <Skeleton className="h-6 w-28" />
          <div className="flex gap-1.5">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-9 w-full rounded-lg" />
        <div className="space-y-2 pt-1">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2.5">
              <Skeleton className="w-12 h-12 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 gap-3">
        <Skeleton className="w-14 h-14 rounded-2xl" />
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3.5 w-64" />
      </div>
    </div>
  );
}

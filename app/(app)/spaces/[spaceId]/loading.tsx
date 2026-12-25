import { Skeleton } from '@/components/ui/skeleton';

export default function SpaceChannelLoading() {
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-screen w-full overflow-hidden bg-background">
      <div className="hidden md:flex w-64 shrink-0 border-r flex-col p-3 space-y-3">
        <Skeleton className="h-10 w-full rounded-lg" />
        <div className="space-y-1.5 pt-2">
          <Skeleton className="h-3 w-20" />
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-9 w-full rounded-2xl" />
          ))}
        </div>
        <div className="space-y-1.5 pt-2">
          <Skeleton className="h-3 w-24" />
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-9 w-full rounded-2xl" />
          ))}
        </div>
      </div>
      <div className="flex-1 flex flex-col h-full">
        <div className="h-14 border-b px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-5 h-5 rounded" />
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="w-8 h-8 rounded-md" />
            <Skeleton className="w-8 h-8 rounded-md" />
          </div>
        </div>
        <div className="flex-1 p-4 space-y-4 overflow-hidden">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="flex gap-2">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-14" />
                </div>
                <Skeleton className={`h-4 ${i % 2 === 0 ? 'w-2/3' : 'w-1/2'}`} />
              </div>
            </div>
          ))}
        </div>
        <div className="p-3 border-t shrink-0">
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

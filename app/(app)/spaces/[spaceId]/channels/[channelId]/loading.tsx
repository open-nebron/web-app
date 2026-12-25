import { Skeleton } from '@/components/ui/skeleton';

export default function ChannelLoading() {
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-screen w-full overflow-hidden bg-background">
      <div className="hidden md:flex w-64 shrink-0 border-r flex-col p-3 space-y-2.5">
        <Skeleton className="h-10 w-full rounded-lg" />
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} className="h-9 w-full rounded-2xl" />
        ))}
      </div>
      <div className="flex-1 flex flex-col h-full">
        <div className="h-14 border-b px-4 flex items-center gap-2.5 shrink-0">
          <Skeleton className="w-5 h-5 rounded" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex-1 p-4 space-y-4 overflow-hidden">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className={`h-4 ${i % 2 === 0 ? 'w-3/5' : 'w-2/5'}`} />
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

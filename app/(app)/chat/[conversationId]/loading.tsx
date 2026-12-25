import { Skeleton } from '@/components/ui/skeleton';

export default function ConversationLoading() {
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] w-full overflow-hidden bg-background">
      <div className="hidden md:flex md:w-80 lg:w-96 shrink-0 h-full border-r flex-col p-3 space-y-3">
        <Skeleton className="h-9 w-full rounded-lg" />
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="flex items-center gap-3 px-2 py-2">
            <Skeleton className="w-11 h-11 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex-1 flex flex-col h-full">
        <div className="h-14 border-b px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 rounded-full" />
            <div className="space-y-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="w-8 h-8 rounded-md" />
            <Skeleton className="w-8 h-8 rounded-md" />
          </div>
        </div>
        <div className="flex-1 p-4 space-y-4 overflow-hidden">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`flex gap-2.5 ${i % 2 === 0 ? 'justify-end' : 'justify-start'}`}>
              {i % 2 !== 0 && <Skeleton className="w-8 h-8 rounded-full shrink-0" />}
              <Skeleton className={`h-12 rounded-2xl ${i % 2 === 0 ? 'w-56' : 'w-64'}`} />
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

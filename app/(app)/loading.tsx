import { Skeleton } from '@/components/ui/skeleton';

export default function AppLoading() {
  return (
    <div className="min-h-screen bg-[color:var(--home-canvas)]">
      <div className="border-b border-[color:var(--home-hairline)] h-11 px-4 md:px-6 flex items-center gap-6 max-w-5xl mx-auto">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-5 flex gap-8 items-start justify-center">
        <div className="flex-1 min-w-0 max-w-2xl space-y-5">
          <div className="flex items-center gap-4 p-3.5 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)]">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col items-center gap-1.5">
                <Skeleton className="w-14 h-14 rounded-full" />
                <Skeleton className="h-3 w-12" />
              </div>
            ))}
          </div>
          <div className="p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] space-y-3">
            <div className="flex gap-3">
              <Skeleton className="w-10 h-10 rounded-full shrink-0" />
              <Skeleton className="h-14 flex-1 rounded-lg" />
            </div>
            <div className="flex justify-end">
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] space-y-3"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-56 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <aside className="hidden lg:flex flex-col w-80 shrink-0 gap-4">
          <div className="p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] space-y-3">
            <Skeleton className="h-4 w-32" />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="w-9 h-9 rounded-full" />
                  <div className="space-y-1">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-2.5 w-16" />
                  </div>
                </div>
                <Skeleton className="h-7 w-16 rounded-md" />
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

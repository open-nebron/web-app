import { Skeleton } from '@/components/ui/skeleton';

export default function ReelsLoading() {
  return (
    <div className="h-[calc(100dvh-3.5rem)] md:h-screen w-full flex items-center justify-center bg-background p-4">
      <Skeleton className="w-full max-w-[380px] h-[82vh] rounded-2xl" />
    </div>
  );
}

import { Skeleton } from '@/components/ui/skeleton';

export default function ChatLoading() {
  return (
    <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 gap-3">
      <Skeleton className="w-14 h-14 rounded-2xl" />
      <Skeleton className="h-5 w-44" />
      <Skeleton className="h-3.5 w-64" />
    </div>
  );
}

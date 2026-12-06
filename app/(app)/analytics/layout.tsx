'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useProfile } from '@/hooks/use-profile';
import { toast } from '@/components/ui/use-toast';
import {
  getCreatorStudioGateMessage,
  getCreatorStudioGateReason,
} from '@/lib/creator-studio';

export default function AnalyticsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { data: profile, isLoading } = useProfile();
  const redirectedRef = React.useRef(false);

  const reason = getCreatorStudioGateReason(profile);

  React.useEffect(() => {
    if (isLoading || reason === null || redirectedRef.current) return;
    redirectedRef.current = true;
    toast({
      title: getCreatorStudioGateMessage(reason),
    });
    router.replace('/');
  }, [isLoading, reason, router]);

  if (isLoading || !profile || reason !== null) {
    return (
      <div
        className="flex-1 flex items-center justify-center min-h-[50vh] p-6"
        data-testid="creator-studio-gate-loading"
      >
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <p className="text-sm">
            {reason ? getCreatorStudioGateMessage(reason) : 'Loading Creator Studio...'}
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

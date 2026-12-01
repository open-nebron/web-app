'use client';

import React from 'react';
import { Lock } from 'lucide-react';

interface PrivateAccountLockProps {
  title?: string;
  description?: string;
}

export function PrivateAccountLock({
  title = 'This account is private',
  description = 'Follow this account to see their photos, reels, and stories.',
}: PrivateAccountLockProps) {
  return (
    <div className="text-center py-14 border rounded-xl bg-card p-6">
      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3 text-muted-foreground">
        <Lock className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">{description}</p>
    </div>
  );
}

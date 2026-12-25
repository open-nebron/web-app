'use client';

import * as React from 'react';
import { Gem } from 'lucide-react';
import { CrystelUpgradeContent } from '@/components/plans/crystel-modal';

export default function CrystelPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Gem className="h-6 w-6 text-purple-400" />
          Nebron Crystel
        </h1>
        <p className="text-sm text-muted-foreground">
          Unlock HD streaming, larger uploads, Space Boosts, and extra Zenuxs Drive storage using your Zenuxs Hub Wallet.
        </p>
      </div>
      <CrystelUpgradeContent />
    </div>
  );
}

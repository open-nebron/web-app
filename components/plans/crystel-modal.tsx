'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, HardDrive, Loader2, Sparkles, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CrystalBadge } from '@/components/plans/crystal-badge';
import { plansApi, ZENUXS_WALLET_URL, type NebronPlan } from '@/lib/plans-api';
import { ApiError } from '@/lib/api';

interface CrystelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CrystelUpgradeContent({ onDone }: { onDone?: () => void }) {
  const queryClient = useQueryClient();
  const [billing, setBilling] = React.useState<'monthly' | 'yearly'>('monthly');
  const [buyingId, setBuyingId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['my-plan-status'],
    queryFn: () => plansApi.getMyPlan(),
    staleTime: 15_000,
  });

  const handlePurchase = async (plan: NebronPlan) => {
    if (plan.id === 'free') return;
    setFeedback(null);
    setBuyingId(plan.id);
    try {
      const res = await plansApi.purchase(plan.id, billing);
      setFeedback({
        type: 'ok',
        text: `${res.planName} active (${res.billingCycle})${
          res.driveBoostGb > 0 ? ` · +${res.driveBoostGb} GB Drive` : ''
        } · Wallet ₹${res.walletBalance}`,
      });
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
        queryClient.invalidateQueries({ queryKey: ['user'] }),
      ]);
      onDone?.();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Purchase failed';
      setFeedback({ type: 'err', text: msg });
    } finally {
      setBuyingId(null);
    }
  };

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center py-14 text-sm text-zinc-400 gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-pink-400" /> Loading plans…
      </div>
    );
  }

  const balance = data.wallet.balance;

  return (
    <div className="space-y-5">
      {/* Compact wallet & billing strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Wallet className="h-4 w-4 text-emerald-400 shrink-0" />
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-zinc-400">Wallet</span>
            <span className="text-sm font-semibold font-mono text-white tabular-nums">
              {data.wallet.connected ? `₹${balance.toFixed(2)}` : 'Offline'}
            </span>
          </div>
          <a
            href={ZENUXS_WALLET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors"
          >
            Top up <ExternalLink className="h-3 w-3 text-zinc-500" />
          </a>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
          {(['monthly', 'yearly'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBilling(b)}
              className={`rounded-md px-3 py-1 font-medium capitalize transition-colors ${
                billing === b ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tier Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {data.plans.map((plan) => {
          const price = billing === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
          const isCurrent = data.planId === plan.id;
          const isLite = plan.id === 'crystel_lite';
          const isCrystel = plan.id === 'crystel';
          const driveGb = Number(plan.limits?.zenuxsDriveBoostGb ?? 0);
          const spaceBoosts = Number(plan.limits?.includedBoosts ?? 0);
          const shortWallet = plan.id !== 'free' && data.wallet.connected && balance < price;

          const cardClass = isCrystel
            ? 'bg-gradient-to-b from-pink-950/70 via-[#1c0c14] to-[#0a0a0a] border-pink-500/45 shadow-[0_0_32px_-12px_rgba(231,61,134,0.55)]'
            : isLite
            ? 'bg-gradient-to-b from-emerald-950/45 via-[#0a1711] to-[#0a0a0a] border-emerald-500/30'
            : 'bg-[#0b0b0e] border-zinc-800/80';

          return (
            <div
              key={plan.id}
              className={`relative flex flex-col rounded-2xl border p-5 space-y-4 overflow-hidden ${cardClass}`}
            >
              {/* Top accent hairline for Lite & Crystel */}
              {isCrystel && (
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-orange-200 via-rose-400 to-fuchsia-400" />
              )}
              {isLite && (
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 to-green-100" />
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <CrystalBadge plan={plan.id} size={24} showEmpty />
                  <div>
                    <h3 className="text-sm font-bold text-white leading-tight">{plan.name}</h3>
                    <p className="text-[11px] text-zinc-500">
                      {isCrystel ? 'Full perks' : isLite ? 'Essential perks' : 'Standard'}
                    </p>
                  </div>
                </div>
                {isCurrent && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isCrystel
                        ? 'bg-pink-500/20 text-pink-200'
                        : isLite
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    Active
                  </span>
                )}
              </div>

              <div>
                <div className="flex items-baseline gap-1 font-mono tabular-nums">
                  <span className="text-3xl font-bold text-white">
                    {price === 0 ? 'Free' : `₹${price}`}
                  </span>
                  {price > 0 && (
                    <span className="text-xs text-zinc-500">
                      /{billing === 'yearly' ? 'yr' : 'mo'}
                    </span>
                  )}
                </div>
                {isCurrent && data.expiresAt && (
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Until {new Date(data.expiresAt).toLocaleDateString()}
                  </p>
                )}
              </div>

              {(driveGb > 0 || spaceBoosts > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {driveGb > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      <HardDrive className="h-3 w-3" /> +{driveGb} GB Drive
                    </span>
                  )}
                  {spaceBoosts > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-pink-500/25 bg-pink-500/10 px-2 py-0.5 text-[11px] font-medium text-pink-300">
                      <Sparkles className="h-3 w-3" /> {spaceBoosts} Boosts
                    </span>
                  )}
                </div>
              )}

              <ul className="space-y-2 text-xs text-zinc-300 flex-1">
                {plan.features.map((feat, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check
                      className="h-3.5 w-3.5 shrink-0 mt-0.5"
                      style={{ color: isCrystel ? '#ffaccb' : isLite ? '#8ef1c5' : '#71717a' }}
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {plan.id === 'free' ? (
                <div className="w-full rounded-lg border border-zinc-800/80 py-2 text-center text-xs font-medium text-zinc-500">
                  {isCurrent ? 'Your plan' : 'Included'}
                </div>
              ) : shortWallet ? (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="w-full border-zinc-700 hover:bg-zinc-800"
                >
                  <a href={ZENUXS_WALLET_URL} target="_blank" rel="noopener noreferrer">
                    Add ₹{(price - balance).toFixed(0)} to Wallet
                  </a>
                </Button>
              ) : (
                <button
                  type="button"
                  disabled={buyingId !== null}
                  onClick={() => void handlePurchase(plan)}
                  className={`w-full rounded-lg py-2 text-xs font-semibold text-white transition-all disabled:opacity-50 ${
                    isCrystel
                      ? 'bg-gradient-to-r from-[#ae2459] via-[#b31d62] to-[#94206b] hover:brightness-110'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {buyingId === plan.id
                    ? 'Processing…'
                    : isCurrent
                    ? `Extend · ₹${price}`
                    : isCrystel && data.planId === 'crystel_lite'
                    ? `Upgrade · ₹${price}`
                    : `Get ${plan.name} · ₹${price}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CrystelModal({ open, onOpenChange }: CrystelModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-[#070709] border-zinc-800">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-white">
            <CrystalBadge plan="crystel" size={22} />
            Nebron Crystel
          </DialogTitle>
          <DialogDescription className="text-zinc-400">
            Distinct profile theme, crystal badge, Space Boosts, and extra Zenuxs Drive storage via Wallet.
          </DialogDescription>
        </DialogHeader>
        <CrystelUpgradeContent />
      </DialogContent>
    </Dialog>
  );
}

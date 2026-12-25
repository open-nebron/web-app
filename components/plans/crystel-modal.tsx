'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, Gem, HardDrive, Loader2, Sparkles, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
        text: `Activated ${res.planName} (${res.billingCycle})!${
          res.driveBoostGb > 0 ? ` +${res.driveBoostGb} GB Zenuxs Drive boost applied.` : ''
        } Wallet balance: ₹${res.walletBalance}.`,
      });
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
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
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading Crystel plans &amp; Zenuxs Wallet…
      </div>
    );
  }

  const paidBalance = data.wallet.balance;

  return (
    <div className="space-y-5">
      {/* Wallet bar + billing toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/40 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Zenuxs Hub Wallet</p>
            <p className="text-sm font-bold font-mono">
              {data.wallet.connected ? `₹${paidBalance.toFixed(2)}` : 'Unavailable'}
            </p>
          </div>
          <a
            href={ZENUXS_WALLET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-2 inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted transition-colors"
          >
            Add money <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="inline-flex rounded-lg border bg-background p-1 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setBilling('monthly')}
            className={`rounded-md px-3 py-1 font-semibold transition-colors ${
              billing === 'monthly' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBilling('yearly')}
            className={`rounded-md px-3 py-1 font-semibold transition-colors ${
              billing === 'yearly' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      {/* Active plan banner */}
      {data.planId !== 'free' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-medium text-purple-200">
            <Sparkles className="h-3.5 w-3.5 text-purple-400" />
            Active: <strong>{data.planName}</strong>
            {data.driveBoostGb > 0 && (
              <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px]">
                +{data.driveBoostGb} GB Drive Boost
              </span>
            )}
            {data.includedBoosts > 0 && (
              <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px]">
                {data.includedBoosts} Space Boosts
              </span>
            )}
          </div>
          {data.expiresAt && (
            <span className="text-muted-foreground">
              Renews / expires {new Date(data.expiresAt).toLocaleDateString()}
            </span>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Plans grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.plans.map((plan) => {
          const price = billing === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
          const isCurrent = data.planId === plan.id;
          const driveGb = Number(plan.limits?.zenuxsDriveBoostGb ?? 0);
          const spaceBoosts = Number(plan.limits?.includedBoosts ?? 0);
          const shortWallet = plan.id !== 'free' && data.wallet.connected && paidBalance < price;

          return (
            <div
              key={plan.id}
              className="flex flex-col rounded-xl border bg-card p-4 space-y-3"
              style={{
                borderColor: plan.highlighted ? `${plan.badgeColor}88` : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-lg border shrink-0"
                    style={{
                      backgroundColor: `${plan.badgeColor}1a`,
                      borderColor: `${plan.badgeColor}40`,
                      color: plan.badgeColor,
                    }}
                  >
                    <Gem className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold leading-tight">{plan.name}</h3>
                    {plan.badgeLabel && (
                      <span
                        className="text-[9px] font-bold uppercase tracking-wider"
                        style={{ color: plan.badgeColor }}
                      >
                        {plan.badgeLabel}
                      </span>
                    )}
                  </div>
                </div>
                {isCurrent && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    Current
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold font-mono">
                  {price === 0 ? 'Free' : `₹${price}`}
                </span>
                {price > 0 && (
                  <span className="text-xs text-muted-foreground">
                    /{billing === 'yearly' ? 'yr' : 'mo'}
                  </span>
                )}
              </div>

              {(driveGb > 0 || spaceBoosts > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {driveGb > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold">
                      <HardDrive className="h-3 w-3 text-sky-400" /> +{driveGb} GB Drive
                    </span>
                  )}
                  {spaceBoosts > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold">
                      <Sparkles className="h-3 w-3 text-purple-400" /> {spaceBoosts} Space Boosts
                    </span>
                  )}
                </div>
              )}

              <ul className="space-y-1.5 text-xs text-muted-foreground flex-1">
                {plan.features.map((feat, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: plan.badgeColor }} />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {plan.id === 'free' ? (
                <Button variant="outline" size="sm" disabled className="w-full">
                  {isCurrent ? 'Active plan' : 'Free tier'}
                </Button>
              ) : shortWallet ? (
                <Button asChild variant="outline" size="sm" className="w-full">
                  <a href={ZENUXS_WALLET_URL} target="_blank" rel="noopener noreferrer">
                    Top up ₹{(price - paidBalance).toFixed(0)} in Wallet
                  </a>
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={buyingId !== null}
                  onClick={() => void handlePurchase(plan)}
                  className="w-full text-white"
                  style={{ backgroundColor: plan.badgeColor }}
                >
                  {buyingId === plan.id ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Processing…
                    </>
                  ) : isCurrent ? (
                    `Extend · Pay ₹${price}`
                  ) : (
                    `Pay ₹${price} with Wallet`
                  )}
                </Button>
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
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gem className="h-5 w-5 text-purple-400" />
            Nebron Crystel &amp; Storage Boost
          </DialogTitle>
          <DialogDescription>
            Upgrade instantly using your Zenuxs Hub Wallet balance. Includes Space Boosts and Zenuxs Drive storage.
          </DialogDescription>
        </DialogHeader>
        <CrystelUpgradeContent />
      </DialogContent>
    </Dialog>
  );
}

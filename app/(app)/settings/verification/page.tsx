'use client';

import * as React from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, ExternalLink, Loader2, XCircle } from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { verificationApi, type VerificationCategory } from '@/lib/verification-api';

const CATEGORIES: Array<{ value: VerificationCategory; label: string }> = [
  { value: 'creator', label: 'Creator' },
  { value: 'brand', label: 'Brand / Business' },
  { value: 'public_figure', label: 'Public Figure' },
  { value: 'journalist', label: 'Journalist / Media' },
  { value: 'government', label: 'Government / Official' },
  { value: 'other', label: 'Other' },
];

export default function VerificationSettingsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [category, setCategory] = React.useState<VerificationCategory>('creator');
  const [reason, setReason] = React.useState('');
  const [documentUrl, setDocumentUrl] = React.useState('');

  const { data: status, isLoading } = useQuery({
    queryKey: ['verification-status'],
    queryFn: () => verificationApi.getStatus(),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      verificationApi.requestVerification({
        category,
        reason: reason.trim(),
        documentUrl: documentUrl.trim() ? documentUrl.trim() : undefined,
      }),
    onSuccess: () => {
      toast({
        title: 'Verification requested',
        description: 'Your application has been submitted for review.',
      });
      setReason('');
      setDocumentUrl('');
      queryClient.invalidateQueries({ queryKey: ['verification-status'] });
    },
    onError: (err: any) => {
      const msg =
        err?.status === 429 && err?.retryAfterDays
          ? `You can reapply in ${err.retryAfterDays} day(s).`
          : err?.message || 'Unable to submit verification request.';
      toast({
        title: 'Request failed',
        description: msg,
        variant: 'destructive',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => verificationApi.cancelRequest(),
    onSuccess: () => {
      toast({
        title: 'Application cancelled',
        description: 'Your pending verification request was withdrawn.',
      });
      queryClient.invalidateQueries({ queryKey: ['verification-status'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Cancel failed',
        description: err?.message || 'Could not cancel pending request.',
        variant: 'destructive',
      });
    },
  });

  const canSubmit = reason.trim().length >= 100 && reason.trim().length <= 1000 && !submitMutation.isPending;

  return (
    <SettingsSection
      title="Verification"
      description="Apply for a verified badge to confirm authenticity on Nebron."
    >
      {isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading verification status...
        </div>
      ) : status?.verified ? (
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-sky-500" />
            <h3 className="text-base font-semibold flex items-center gap-1.5">
              Verified Account
              <VerifiedBadge verified={true} category={status.category} size="md" />
            </h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Category: <span className="font-medium text-foreground capitalize">{status.category?.replace(/_/g, ' ') || 'General'}</span>
          </p>
          {status.verifiedAt && (
            <p className="text-sm text-muted-foreground">
              Verified on {format(new Date(status.verifiedAt), 'PPP')}
            </p>
          )}
          <div className="pt-1">
            <Link
              href="/settings/privacy"
              className="text-sm font-medium text-primary hover:underline inline-flex items-center gap-1"
            >
              Learn more about verification <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : status?.pendingRequest ? (
        <div className="rounded-lg border bg-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-amber-500" />
            <h3 className="text-base font-semibold">Application under review</h3>
          </div>
          <div className="text-sm text-muted-foreground space-y-1">
            <p>
              Category:{' '}
              <span className="font-medium text-foreground capitalize">
                {status.pendingRequest.category.replace(/_/g, ' ')}
              </span>
            </p>
            <p>Submitted {format(new Date(status.pendingRequest.createdAt), 'PPP')}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={cancelMutation.isPending}
            onClick={() => cancelMutation.mutate()}
          >
            {cancelMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Cancel application
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {status?.lastRejection && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
                <XCircle className="h-4 w-4" />
                Previous application was not approved
              </div>
              <p className="text-sm text-foreground">{status.lastRejection.reason}</p>
              <p className="text-xs text-muted-foreground">
                You can reapply on {format(new Date(status.lastRejection.canRetryAt), 'PPP')}.
              </p>
            </div>
          )}

          <form
            className="space-y-4 rounded-lg border bg-card p-6"
            onSubmit={(e) => {
              e.preventDefault();
              submitMutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="verification-category">Category</Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as VerificationCategory)}
              >
                <SelectTrigger id="verification-category">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="verification-reason">Why should your account be verified?</Label>
              <Textarea
                id="verification-reason"
                rows={4}
                placeholder="Describe your public presence, notable work, or official role (100–1000 characters)..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
              />
              <p className="text-xs text-muted-foreground">
                {reason.trim().length} / 1000 characters (minimum 100)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="verification-doc-url">Supporting URL (optional)</Label>
              <Input
                id="verification-doc-url"
                type="url"
                placeholder="https://example.com/official-profile-or-press"
                value={documentUrl}
                onChange={(e) => setDocumentUrl(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={!canSubmit}>
              {submitMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Submit application
            </Button>
          </form>
        </div>
      )}
    </SettingsSection>
  );
}

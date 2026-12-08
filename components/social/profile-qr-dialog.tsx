'use client';

import * as React from 'react';
import { Check, Copy, Download, QrCode, Share2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { ShareDialog } from '@/components/social/ShareDialog';
import { toast } from '@/components/ui/use-toast';
import { getProfileShareUrl, getUserQrImageUrl } from '@/lib/qr-utils';
import { normalizeStorageUrl } from '@/lib/utils';

export interface ProfileQrDialogProps {
  profile: {
    userId: string;
    username: string;
    name?: string | null;
    avatarUrl?: string | null;
    verified?: boolean;
    verificationCategory?: string | null;
    isPrivate?: boolean;
  };
  trigger?: React.ReactNode;
  buttonVariant?: 'default' | 'outline' | 'ghost' | 'secondary';
  buttonSize?: 'default' | 'sm' | 'lg' | 'icon';
  buttonClassName?: string;
  label?: string;
  onTriggerClick?: () => void;
}

export function ProfileQrDialog({
  profile,
  trigger,
  buttonVariant = 'outline',
  buttonSize = 'sm',
  buttonClassName,
  label = 'Share profile',
  onTriggerClick,
}: ProfileQrDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);

  const shareUrl = React.useMemo(() => getProfileShareUrl(profile), [profile]);
  const qrSrc = React.useMemo(() => getUserQrImageUrl(profile.userId, 512), [profile.userId]);
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const displayName = profile.name || profile.username;
  const initial = (displayName[0] || 'U').toUpperCase();

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast({
        title: 'Profile link copied',
        description: shareUrl,
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        variant: 'destructive',
        title: 'Copy failed',
        description: 'Could not copy profile link to clipboard.',
      });
    }
  };

  const handleDownloadQr = async () => {
    try {
      setDownloading(true);
      const res = await fetch(qrSrc);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${profile.username || 'nebron'}-qr.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      toast({
        variant: 'destructive',
        title: 'Download failed',
        description: 'Could not download QR code image.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `${displayName} (@${profile.username}) on Nebron`,
        text: `Check out @${profile.username} on Nebron`,
        url: shareUrl,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      toast({
        variant: 'destructive',
        title: 'Share failed',
        description: 'Could not share profile link.',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            type="button"
            variant={buttonVariant}
            size={buttonSize}
            className={buttonClassName}
            data-testid="share-profile-qr-btn"
            onClick={onTriggerClick}
          >
            <QrCode className="h-4 w-4 mr-1.5" />
            {label}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm" data-testid="profile-qr-dialog">
        <DialogHeader className="text-center sm:text-center">
          <DialogTitle className="flex items-center justify-center gap-1.5">
            <span>{displayName}</span>
            <VerifiedBadge
              verified={profile.verified}
              category={profile.verificationCategory}
              size="sm"
            />
          </DialogTitle>
          <DialogDescription>
            @{profile.username} · Scan to open profile on Nebron
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center py-2 space-y-4">
          <div className="relative p-3 rounded-2xl bg-white border shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrSrc}
              alt={`QR code for @${profile.username}`}
              className="w-56 h-56 object-contain rounded-lg"
              data-testid="profile-qr-image"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Avatar className="h-11 w-11 border-2 border-white shadow-md bg-white">
                {profile.avatarUrl && (
                  <AvatarImage src={normalizeStorageUrl(profile.avatarUrl)} alt={displayName} />
                )}
                <AvatarFallback className="text-xs font-bold bg-primary text-primary-foreground">
                  {initial}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>

          <p
            className="text-xs text-muted-foreground break-all text-center px-2 select-all"
            data-testid="profile-qr-share-url"
          >
            {shareUrl}
          </p>

          <div className="grid grid-cols-2 gap-2 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyLink}
              className="gap-1.5"
              data-testid="copy-profile-link-btn"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleDownloadQr}
              disabled={downloading}
              className="gap-1.5"
              data-testid="download-qr-btn"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Saving...' : 'Download QR'}
            </Button>
          </div>

          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setShareOpen(true)}
            className="w-full gap-1.5"
            data-testid="share-profile-inapp-btn"
          >
            <Share2 className="h-4 w-4" />
            Share in Nebron / External
          </Button>

          {canNativeShare && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleNativeShare}
              className="w-full gap-1.5"
              data-testid="native-share-qr-btn"
            >
              <Share2 className="h-4 w-4" />
              Share via device
            </Button>
          )}
        </div>
      </DialogContent>

      <ShareDialog
        contentType="profile"
        contentId={profile.userId}
        username={profile.username}
        title={displayName}
        isPrivate={profile.isPrivate}
        customUrl={shareUrl}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
    </Dialog>
  );
}

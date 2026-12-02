'use client';

import * as React from 'react';
import { Loader2, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useUpdateProfile } from '@/hooks/use-profile';
import { toast } from '@/components/ui/use-toast';
import type { UserProfile } from '@/lib/types';

const INLINE_DRAFT_KEY = 'nebron:profile_edit_draft';

interface InlineProfileEditProps {
  profile: UserProfile;
  onClose: () => void;
}

export function InlineProfileEdit({ profile, onClose }: InlineProfileEditProps) {
  const updateProfile = useUpdateProfile();

  const initialDraft = React.useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(INLINE_DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<{
            name: string;
            bio: string;
            link: string;
            about: string;
          }>;
          return {
            name: parsed.name ?? (profile.name || ''),
            bio: parsed.bio ?? (profile.bio || ''),
            link: parsed.link ?? (profile.link || ''),
            about: parsed.about ?? (profile.about || ''),
          };
        }
      } catch {
        // Ignore storage errors
      }
    }
    return {
      name: profile.name || '',
      bio: profile.bio || '',
      link: profile.link || '',
      about: profile.about || '',
    };
  }, [profile.name, profile.bio, profile.link, profile.about]);

  const [name, setName] = React.useState(initialDraft.name);
  const [bio, setBio] = React.useState(initialDraft.bio);
  const [link, setLink] = React.useState(initialDraft.link);
  const [about, setAbout] = React.useState(initialDraft.about);

  // Auto-save draft while typing
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          INLINE_DRAFT_KEY,
          JSON.stringify({ name, bio, link, about })
        );
      } catch {
        // Ignore quota errors
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [name, bio, link, about]);

  const clearDraft = () => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(INLINE_DRAFT_KEY);
      } catch {
        // Ignore
      }
    }
  };

  const handleCancel = () => {
    clearDraft();
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLink = link.trim();
    if (cleanLink) {
      try {
        const u = new URL(cleanLink);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          toast({
            variant: 'destructive',
            title: 'Invalid link',
            description: 'Link must start with http:// or https://',
          });
          return;
        }
      } catch {
        toast({
          variant: 'destructive',
          title: 'Invalid link',
          description: 'Please enter a valid URL.',
        });
        return;
      }
    }

    try {
      await updateProfile.mutateAsync({
        name: name.trim() || null,
        bio: bio.trim() || null,
        link: cleanLink || null,
        about: about.trim() || null,
      });
      clearDraft();
      toast({ title: 'Saved' });
      onClose();
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Could not update profile.',
      });
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 pt-4" data-testid="inline-profile-edit">
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base">Edit Profile Inline</CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-full"
            onClick={handleCancel}
            aria-label="Close inline editor"
          >
            <X className="w-4 h-4" />
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="inline-name">Display name</Label>
                <Input
                  id="inline-name"
                  value={name}
                  maxLength={80}
                  onChange={(e) => setName(e.target.value)}
                  disabled={updateProfile.isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inline-link">Website link</Label>
                <Input
                  id="inline-link"
                  placeholder="https://example.com"
                  value={link}
                  maxLength={200}
                  onChange={(e) => setLink(e.target.value)}
                  disabled={updateProfile.isPending}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <Label htmlFor="inline-bio">Bio</Label>
                <span className="text-muted-foreground">{bio.length}/300</span>
              </div>
              <Textarea
                id="inline-bio"
                rows={2}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                disabled={updateProfile.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <Label htmlFor="inline-about">About</Label>
                <span className="text-muted-foreground">{about.length}/2000</span>
              </div>
              <Textarea
                id="inline-about"
                rows={3}
                maxLength={2000}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                disabled={updateProfile.isPending}
              />
            </div>

            {/* Sticky bottom Save/Cancel bar */}
            <div className="sticky bottom-0 z-20 -mx-6 px-6 py-3 bg-card/95 backdrop-blur border-t flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancel}
                disabled={updateProfile.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={updateProfile.isPending}
                className="gap-1.5"
              >
                {updateProfile.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save changes</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

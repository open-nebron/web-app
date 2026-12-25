'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppHeader } from '@/components/layout/app-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useCreateFromTemplate, useCreateSpace } from '@/hooks/useSpaces';
import {
  SPACE_TEMPLATE_CATALOG,
  type SpaceTemplateId,
  type SpaceVisibility,
} from '@/lib/spaces-api';
import { toast } from '@/components/ui/use-toast';
import { LayoutTemplate, Loader2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function CreateSpacePage() {
  const router = useRouter();
  const createMutation = useCreateSpace();
  const templateMutation = useCreateFromTemplate();

  const [mode, setMode] = useState<'blank' | 'template'>('blank');
  const [templateId, setTemplateId] = useState<SpaceTemplateId>('community');
  const [visibility, setVisibility] = useState<SpaceVisibility>('unlisted');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const isPending = createMutation.isPending || templateMutation.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      toast({
        variant: 'destructive',
        title: 'Invalid space name',
        description: 'Name must be at least 2 characters.',
      });
      return;
    }

    try {
      const created =
        mode === 'template'
          ? await templateMutation.mutateAsync({
              templateId,
              name: cleaned,
              ...(description.trim() ? { description: description.trim() } : {}),
              visibility,
            })
          : await createMutation.mutateAsync({
              name: cleaned,
              ...(description.trim() ? { description: description.trim() } : {}),
              visibility,
            });
      toast({
        title: 'Space created',
        description: `${created.space.name} is ready.`,
      });
      const firstText = created.channels.find((c) => c.kind === 'text') || created.channels[0];
      router.push(
        firstText
          ? `/spaces/${created.space.id}/channels/${firstText.id}`
          : `/spaces/${created.space.id}`
      );
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not create space',
        description: err instanceof Error ? err.message : 'Creation failed',
      });
    }
  };

  const selectedTpl = SPACE_TEMPLATE_CATALOG.find((t) => t.id === templateId)!;

  return (
    <div>
      <AppHeader title="Create Space" />
      <div className="max-w-2xl mx-auto p-6">
        <Card>
          <CardHeader>
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-2">
              <Sparkles className="w-5 h-5" />
            </div>
            <CardTitle>Create a New Space</CardTitle>
            <CardDescription>
              Start fresh or launch quickly from a pre-configured community template.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-muted">
              <button
                type="button"
                onClick={() => setMode('blank')}
                className={cn(
                  'py-2 px-3 rounded-md text-xs font-medium transition-colors',
                  mode === 'blank' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'
                )}
              >
                Blank Space
              </button>
              <button
                type="button"
                onClick={() => setMode('template')}
                data-testid="create-from-template-tab"
                className={cn(
                  'py-2 px-3 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
                  mode === 'template' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'
                )}
              >
                <LayoutTemplate className="w-3.5 h-3.5" /> From Template
              </button>
            </div>

            {mode === 'template' && (
              <div className="space-y-3">
                <Label>Choose Template</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SPACE_TEMPLATE_CATALOG.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      data-testid={`template-card-${tpl.id}`}
                      onClick={() => setTemplateId(tpl.id)}
                      className={cn(
                        'text-left border rounded-xl p-3 transition-colors space-y-1',
                        templateId === tpl.id
                          ? 'border-primary bg-primary/5'
                          : 'hover:border-primary/40'
                      )}
                    >
                      <div className="font-semibold text-sm">{tpl.label}</div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">
                        {tpl.description}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border bg-muted/30 p-3 space-y-2 text-xs">
                  <div className="font-medium text-foreground">
                    Template Preview: {selectedTpl.label}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {selectedTpl.channels.map((ch) => (
                      <Badge key={ch} variant="secondary" className="text-[10px]">
                        {ch}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {selectedTpl.roles.map((r) => (
                      <Badge key={r} variant="outline" className="text-[10px]">
                        {r}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="wizard-space-name">Space Name</Label>
                <Input
                  id="wizard-space-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nebron Creators"
                  maxLength={100}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="wizard-space-desc">Description (optional)</Label>
                <Textarea
                  id="wizard-space-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share updates, hang out in voice, collaborate..."
                  maxLength={500}
                  rows={3}
                />
              </div>

              <div className="space-y-2">
                <Label>Visibility</Label>
                <Select
                  value={visibility}
                  onValueChange={(v) => setVisibility(v as SpaceVisibility)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open Community (No Login / Join to View)</SelectItem>
                    <SelectItem value="unlisted">Unlisted (Invite only)</SelectItem>
                    <SelectItem value="public">Public (Visible in Discover directory)</SelectItem>
                    <SelectItem value="private">Private (Join requests / invite only)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => router.back()}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending} data-testid="create-space-submit-btn">
                  {isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {mode === 'template' ? 'Create from Template' : 'Create Space'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

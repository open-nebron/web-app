'use client';

import React, { useEffect, useState } from 'react';
import { Bot, X } from 'lucide-react';
import { useWsEvent } from '@/hooks/use-ws';
import { sendBotInteraction, type BotModalPrompt } from '@/lib/bot-interactions-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';

export function BotModalOverlay() {
  const [modalPrompt, setModalPrompt] = useState<BotModalPrompt | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useWsEvent('bot.modal.open', (raw: unknown) => {
    const payload =
      (raw as { payload?: BotModalPrompt })?.payload ?? (raw as BotModalPrompt);
    if (!payload?.interactionId || !payload?.fields) return;
    const initial: Record<string, string> = {};
    for (const f of payload.fields) {
      initial[f.customId] = f.value ?? '';
    }
    setValues(initial);
    setModalPrompt(payload);
  });

  useEffect(() => {
    if (!modalPrompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalPrompt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalPrompt]);

  if (!modalPrompt) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of modalPrompt.fields) {
      if (f.required && !(values[f.customId] || '').trim()) {
        toast({
          variant: 'destructive',
          title: 'Missing field',
          description: `${f.label} is required`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      await sendBotInteraction({
        type: 'modal_submit',
        botId: modalPrompt.botId,
        conversationId: modalPrompt.conversationId,
        customId: modalPrompt.customId,
        fields: values,
        parentInteractionId: modalPrompt.interactionId,
      });
      setModalPrompt(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Modal submit failed',
        description: err?.message || 'Could not submit modal',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={modalPrompt.title}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-background shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-indigo-500" />
            <div>
              <h2 className="text-base font-semibold text-foreground">{modalPrompt.title}</h2>
              {modalPrompt.botName && (
                <p className="text-xs text-muted-foreground">{modalPrompt.botName}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalPrompt(null)}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {modalPrompt.fields.map((field) => (
            <div key={field.customId} className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {field.label}
                {field.required && <span className="text-red-500 ml-0.5">*</span>}
              </label>
              {field.style === 'paragraph' ? (
                <textarea
                  rows={4}
                  value={values[field.customId] ?? ''}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [field.customId]: e.target.value }))
                  }
                  placeholder={field.placeholder || ''}
                  minLength={field.minLength}
                  maxLength={field.maxLength}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              ) : (
                <Input
                  value={values[field.customId] ?? ''}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [field.customId]: e.target.value }))
                  }
                  placeholder={field.placeholder || ''}
                  minLength={field.minLength}
                  maxLength={field.maxLength}
                />
              )}
            </div>
          ))}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalPrompt(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

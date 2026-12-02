'use client';

import * as React from 'react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useProfile } from '@/hooks/use-profile';
import { useCreatePost } from '@/hooks/usePosts';
import { socialApi } from '@/lib/social-api';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';
import {
  TokenAutocompleteDropdown,
  useTokenComposerInput,
} from './token-autocomplete';
import { Image as ImageIcon, Loader2, Send, X } from 'lucide-react';

interface PostComposerProps {
  placeholder?: string;
  className?: string;
  onSuccess?: () => void;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const DRAFT_STORAGE_KEY = 'nebron:post_draft';
const DRAFT_PROMPT_AGE_MS = 60 * 60 * 1000; // 1h

export function PostComposer({
  placeholder = "What's on your mind?",
  className,
  onSuccess,
}: PostComposerProps) {
  const { data: profile } = useProfile();
  const [body, setBody] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [staleDraftPrompt, setStaleDraftPrompt] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const createPostMutation = useCreatePost();

  const maxChars = 500;
  const remainingChars = maxChars - body.length;
  const isOverLimit = remainingChars < 0;
  const isEmpty = body.trim().length === 0;

  // Restore saved draft on mount (auto-restore if <1h, prompt if >=1h)
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { body?: string; savedAt?: number };
      if (!parsed.body || !parsed.body.trim()) return;
      const age = Date.now() - (parsed.savedAt || 0);
      if (age >= DRAFT_PROMPT_AGE_MS) {
        setStaleDraftPrompt(parsed.body);
      } else {
        setBody(parsed.body);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Auto-save draft every 3s while user has text
  React.useEffect(() => {
    const interval = setInterval(() => {
      try {
        const text = bodyRef.current;
        if (text.trim().length > 0) {
          localStorage.setItem(
            DRAFT_STORAGE_KEY,
            JSON.stringify({ body: text, savedAt: Date.now() })
          );
        } else {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
      }
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const uploadSelectedFile = async (file: File) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast({
        variant: 'destructive',
        title: 'Unsupported file type',
        description: 'Please select a JPEG, PNG, or WebP image.',
      });
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      toast({
        variant: 'destructive',
        title: 'Image too large',
        description: 'Image must be 10MB or less.',
      });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setImageFile(file);
    setImagePreview(previewUrl);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const res = await socialApi.uploadPostImageFile(file, (percent) => {
        setUploadProgress(percent);
      });
      setImageKey(res.objectKey);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Image upload failed';
      toast({
        variant: 'destructive',
        title: 'Upload failed',
        description: message,
      });
      setImageFile(null);
      setImagePreview(null);
      setImageKey(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadSelectedFile(file);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (isUploading || imagePreview) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const pasted = item.getAsFile();
        if (pasted) {
          e.preventDefault();
          await uploadSelectedFile(pasted);
          break;
        }
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    if (isUploading || imagePreview) return;
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped && dropped.type.startsWith('image/')) {
      await uploadSelectedFile(dropped);
    }
  };

  const handleRemoveImage = async () => {
    if (imageKey) {
      socialApi.deletePostImage(imageKey).catch(() => {});
    }
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview(null);
    setImageKey(null);
    setUploadProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submitPost = React.useCallback(() => {
    if (isEmpty || isOverLimit || createPostMutation.isPending || isUploading) return;

    createPostMutation.mutate(
      {
        body: body.trim(),
        imageKey: imageKey || undefined,
      },
      {
        onSuccess: () => {
          setBody('');
          setImageFile(null);
          setImagePreview(null);
          setImageKey(null);
          setStaleDraftPrompt(null);
          try {
            localStorage.removeItem(DRAFT_STORAGE_KEY);
          } catch {
            // ignore
          }
          if (fileInputRef.current) fileInputRef.current.value = '';
          if (onSuccess) onSuccess();
        },
      }
    );
  }, [body, createPostMutation, imageKey, isEmpty, isOverLimit, isUploading, onSuccess]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    submitPost();
  };

  const autocomplete = useTokenComposerInput({
    value: body,
    setValue: setBody,
    inputRef: textareaRef,
    onSubmit: submitPost,
  });

  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submitPost();
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (autocomplete.activeToken) {
      autocomplete.handleKeyDown(e);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      submitPost();
    }
  };

  const dynamicRows = Math.min(12, Math.max(3, body.split('\n').length));

  const authorInitials = (profile?.name || profile?.username || 'U')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!imagePreview && !isUploading) setIsDraggingImage(true);
      }}
      onDragLeave={() => setIsDraggingImage(false)}
      onDrop={handleDrop}
      className={cn(
        'p-4 border rounded-xl bg-card shadow-sm transition-colors',
        isDraggingImage && 'border-primary ring-2 ring-primary/30 bg-primary/5',
        className
      )}
    >
      {staleDraftPrompt && (
        <div
          data-testid="post-restore-draft-banner"
          className="mb-3 flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs"
        >
          <span className="text-muted-foreground">Restore unsaved draft?</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                setBody(staleDraftPrompt);
                setStaleDraftPrompt(null);
              }}
            >
              Restore
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => {
                setStaleDraftPrompt(null);
                try {
                  localStorage.removeItem(DRAFT_STORAGE_KEY);
                } catch {
                  // ignore
                }
              }}
            >
              Discard
            </Button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown}>
        <div className="flex gap-3">
          <Avatar className="w-10 h-10 shrink-0">
            <AvatarImage
              src={profile?.avatarUrl ? normalizeStorageUrl(profile.avatarUrl) : undefined}
              alt={profile?.username || 'User'}
            />
            <AvatarFallback>{authorInitials}</AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-3 relative">
            <TokenAutocompleteDropdown
              activeToken={autocomplete.activeToken}
              options={autocomplete.options}
              isLoading={autocomplete.isLoading}
              highlightedIndex={autocomplete.highlightedIndex}
              onSelect={autocomplete.handleSelectOption}
            />
            <Textarea
              ref={textareaRef}
              value={body}
              onChange={autocomplete.handleInputChange}
              onClick={autocomplete.handleCursorEvent}
              onKeyUp={autocomplete.handleCursorEvent}
              onBlur={autocomplete.clearAutocomplete}
              onKeyDown={handleTextareaKeyDown}
              onPaste={handlePaste}
              placeholder={placeholder}
              rows={dynamicRows}
              className="resize-none border-none focus-visible:ring-0 p-0 text-base shadow-none bg-transparent placeholder:text-muted-foreground max-h-[300px] overflow-y-auto"
            />

            {/* Image Preview */}
            {imagePreview && (
              <div className="relative inline-block max-w-full overflow-hidden rounded-lg border border-border/60 bg-muted/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreview}
                  alt="Post preview"
                  className={cn(
                    'max-h-56 max-w-full object-contain rounded-lg',
                    isUploading && 'opacity-60'
                  )}
                />

                {isUploading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 text-white gap-1.5 p-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-xs font-medium">
                      Uploading {uploadProgress !== null ? `${uploadProgress}%` : ''}
                    </span>
                  </div>
                )}

                {!isUploading && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={handleRemoveImage}
                    className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <X className="w-4 h-4" />
                    <span className="sr-only">Remove image</span>
                  </Button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-border/50">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={isUploading || Boolean(imagePreview)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || Boolean(imagePreview)}
                  className="gap-1.5 text-muted-foreground hover:text-foreground h-8 px-2.5"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-xs font-normal">Add image</span>
                </Button>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'text-xs font-medium',
                    isOverLimit
                      ? 'text-destructive font-bold'
                      : remainingChars <= 50
                      ? 'text-amber-500'
                      : 'text-muted-foreground'
                  )}
                >
                  {body.length} / {maxChars}
                </span>

                <Button
                  type="submit"
                  disabled={
                    isEmpty || isOverLimit || createPostMutation.isPending || isUploading
                  }
                  size="sm"
                  className="gap-1.5"
                >
                  {createPostMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Posting...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Post
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

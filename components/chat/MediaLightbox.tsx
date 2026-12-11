'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Link2,
  Loader2,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ChatMessageEnvelope } from '@/lib/chat-types';
import { getCachedMediaObjectUrl } from '@/lib/chat-media';
import { toast } from '@/components/ui/use-toast';

export interface MediaLightboxItem {
  fileKey: string;
  mimeType?: string | null;
  isEncrypted?: boolean;
  envelope?: ChatMessageEnvelope | null;
  messageUrl?: string;
  filename?: string;
  initialObjectUrl?: string | null;
}

interface MediaLightboxProps {
  open: boolean;
  items: MediaLightboxItem[];
  initialIndex?: number;
  onClose: () => void;
}

async function copyImageBlobToClipboard(objectUrl: string): Promise<void> {
  const res = await fetch(objectUrl);
  const rawBlob = await res.blob();
  if (rawBlob.type === 'image/png') {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': rawBlob })]);
    return;
  }

  // Convert JPEG/WebP/etc. to PNG for universal ClipboardItem support
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('image_load_failed'));
    img.src = objectUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  ctx.drawImage(img, 0, 0);

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('png_encode_failed'));
    }, 'image/png');
  });

  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
}

export function MediaLightbox({
  open,
  items,
  initialIndex = 0,
  onClose,
}: MediaLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setIndex(Math.max(0, Math.min(initialIndex, items.length - 1)));
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }
  }, [open, initialIndex, items.length]);

  const currentItem = items[index] ?? null;
  const currentFileKey = currentItem?.fileKey ?? null;
  const currentMimeType = currentItem?.mimeType ?? null;
  const currentIsEncrypted = currentItem?.isEncrypted ?? false;
  const currentCiphertext = currentItem?.envelope?.ciphertext ?? null;
  const currentInitialUrl = currentItem?.initialObjectUrl ?? null;

  useEffect(() => {
    if (!open || !currentFileKey) {
      setObjectUrl(null);
      setLoading(false);
      return;
    }

    setScale(1);
    setOffset({ x: 0, y: 0 });

    if (currentInitialUrl) {
      setObjectUrl(currentInitialUrl);
      setLoading(false);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setObjectUrl(null);

    getCachedMediaObjectUrl({
      fileKey: currentFileKey,
      mimeType: currentMimeType,
      isEncrypted: currentIsEncrypted,
      envelope: currentItem?.envelope,
    })
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setObjectUrl(url);
      })
      .catch(() => {
        if (active) setObjectUrl(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [
    open,
    currentFileKey,
    currentMimeType,
    currentIsEncrypted,
    currentCiphertext,
    currentInitialUrl,
  ]);

  const goPrev = useCallback(() => {
    if (items.length <= 1) return;
    setIndex((prev) => (prev - 1 + items.length) % items.length);
  }, [items.length]);

  const goNext = useCallback(() => {
    if (items.length <= 1) return;
    setIndex((prev) => (prev + 1) % items.length);
  }, [items.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, goPrev, goNext]);

  if (!open || !currentItem) return null;

  const isImage = Boolean(currentItem.mimeType?.startsWith('image/'));
  const isVideo = Boolean(currentItem.mimeType?.startsWith('video/'));
  const filename =
    currentItem.filename || currentItem.fileKey.split('/').pop() || 'attachment';

  const handleDownload = () => {
    if (!objectUrl) return;
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyImage = async () => {
    if (!objectUrl || !isImage) return;
    try {
      await copyImageBlobToClipboard(objectUrl);
      toast({ title: 'Image copied', description: 'Copied image to clipboard.' });
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Clipboard image copy is not supported in this browser.',
        variant: 'destructive',
      });
    }
  };

  const handleCopyLink = async () => {
    if (currentItem.isEncrypted) return;
    const url =
      currentItem.messageUrl ||
      (typeof window !== 'undefined' ? window.location.href : '');
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copied', description: 'Message link copied to clipboard.' });
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy link.',
        variant: 'destructive',
      });
    }
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!isImage) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setScale((prev) => Math.max(0.5, Math.min(4, Number((prev + delta).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!isImage) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !dragStartRef.current) return;
    setOffset({
      x: dragStartRef.current.origX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.origY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="media-lightbox"
    >
      {/* Top-Right Action Bar */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-lg bg-zinc-900/80 border border-white/10 p-1.5 backdrop-blur-sm">
        {isImage && (
          <>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(4, Number((s + 0.25).toFixed(2))))}
              className="p-2 rounded-md text-zinc-200 hover:bg-white/10"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
              className="p-2 rounded-md text-zinc-200 hover:bg-white/10"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setScale(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="p-2 rounded-md text-zinc-200 hover:bg-white/10"
              title="Reset view"
              aria-label="Reset view"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={handleFullscreen}
          className="p-2 rounded-md text-zinc-200 hover:bg-white/10"
          title="Fullscreen"
          aria-label="Fullscreen"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={!objectUrl}
          className="p-2 rounded-md text-zinc-200 hover:bg-white/10 disabled:opacity-40"
          title="Download"
          aria-label="Download"
        >
          <Download className="w-4 h-4" />
        </button>
        {isImage && (
          <button
            type="button"
            onClick={() => void handleCopyImage()}
            disabled={!objectUrl}
            className="p-2 rounded-md text-zinc-200 hover:bg-white/10 disabled:opacity-40"
            title="Copy Image"
            aria-label="Copy Image"
          >
            <Copy className="w-4 h-4" />
          </button>
        )}
        {!currentItem.isEncrypted && (
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="p-2 rounded-md text-zinc-200 hover:bg-white/10"
            title="Copy Link"
            aria-label="Copy Link"
          >
            <Link2 className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-md text-zinc-200 hover:bg-white/10"
          title="Close"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Carousel Arrows */}
      {items.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-zinc-900/80 border border-white/10 text-white hover:bg-white/20"
            aria-label="Previous media"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-zinc-900/80 border border-white/10 text-white hover:bg-white/20"
            aria-label="Next media"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Centered Media */}
      <div
        className="max-w-[92vw] max-h-[86vh] flex items-center justify-center overflow-hidden"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        {loading ? (
          <div className="flex items-center gap-2 text-zinc-300 text-sm">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading media...</span>
          </div>
        ) : !objectUrl ? (
          <div className="text-zinc-400 text-sm">Media unavailable</div>
        ) : isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={objectUrl}
            alt={filename}
            draggable={false}
            className="max-w-[90vw] max-h-[84vh] object-contain rounded-lg transition-transform duration-75"
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              cursor: isDragging ? 'grabbing' : scale > 1 ? 'grab' : 'default',
            }}
          />
        ) : isVideo ? (
          <video
            src={objectUrl}
            controls
            autoPlay
            className="max-w-[90vw] max-h-[84vh] rounded-lg"
          />
        ) : (
          <div className="text-zinc-200 text-sm">{filename}</div>
        )}
      </div>
    </div>
  );
}

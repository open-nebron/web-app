'use client';

import * as React from 'react';
import {
  Camera,
  Clock,
  Eraser,
  Image as ImageIcon,
  Loader2,
  Move,
  PenTool,
  Plus,
  Sticker,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/use-toast';
import { StickerPicker } from '@/components/stickers/sticker-picker';
import { useCreateStory } from '@/hooks/useStories';
import type { StickerItem } from '@/lib/stickers-api';
import { isAcceptedMp4File } from '@/lib/reels-api';
import { readVideoMetadata } from '@/lib/video-metadata';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import type { StoryMediaType } from '@/lib/types';

interface StoryComposerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ACCEPTED_VIDEO_TYPES = ['video/mp4'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_DURATION_SECONDS = 15;

const COLOR_OPTIONS = [
  { id: 'white', label: 'White', hex: '#ffffff', swatchClass: 'bg-white border-border' },
  { id: 'rose', label: 'Red', hex: '#f43f5e', swatchClass: 'bg-rose-500 border-rose-500' },
  { id: 'amber', label: 'Yellow', hex: '#fbbf24', swatchClass: 'bg-amber-400 border-amber-400' },
  { id: 'emerald', label: 'Green', hex: '#10b981', swatchClass: 'bg-emerald-500 border-emerald-500' },
  { id: 'sky', label: 'Blue', hex: '#0ea5e9', swatchClass: 'bg-sky-500 border-sky-500' },
  { id: 'purple', label: 'Purple', hex: '#a855f7', swatchClass: 'bg-purple-500 border-purple-500' },
] as const;

interface TextOverlay {
  id: string;
  text: string;
  color: string;
  xRatio: number;
  yRatio: number;
}

interface StickerOverlay {
  id: string;
  url: string;
  name: string;
  xRatio: number;
  yRatio: number;
}

interface DrawStroke {
  color: string;
  width: number;
  points: Array<{ xRatio: number; yRatio: number }>;
}

interface StoryDraftSlide {
  id: string;
  file: File;
  mediaType: StoryMediaType;
  previewUrl: string;
  previewPlayable?: boolean;
  duration: number;
  caption: string;
  texts: TextOverlay[];
  stickers: StickerOverlay[];
  strokes: DrawStroke[];
}

export function StoryComposer({ open, onOpenChange, onSuccess }: StoryComposerProps) {
  const [slides, setSlides] = React.useState<StoryDraftSlide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = React.useState(0);
  const [toolMode, setToolMode] = React.useState<'move' | 'draw' | 'text'>('move');
  const [activeColor, setActiveColor] = React.useState<string>('#ffffff');
  const [brushWidth, setBrushWidth] = React.useState<number>(6);
  const [pendingText, setPendingText] = React.useState('');
  const [stickerPickerOpen, setStickerPickerOpen] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<number | null>(null);
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const baseImageRef = React.useRef<HTMLImageElement | null>(null);
  const stickerImgCache = React.useRef<Map<string, HTMLImageElement>>(new Map());
  const activeStrokeRef = React.useRef<DrawStroke | null>(null);
  const dragTargetRef = React.useRef<{ kind: 'text' | 'sticker'; id: string } | null>(null);

  const createStoryMutation = useCreateStory();
  const activeSlide = slides[activeSlideIdx] ?? null;

  const resetForm = React.useCallback(() => {
    setSlides((prev) => {
      for (const s of prev) URL.revokeObjectURL(s.previewUrl);
      return [];
    });
    setActiveSlideIdx(0);
    setToolMode('move');
    setPendingText('');
    setStickerPickerOpen(false);
    setUploadProgress(null);
    setValidationError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  }, []);

  React.useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open, resetForm]);

  const updateActiveSlide = React.useCallback(
    (updater: (slide: StoryDraftSlide) => StoryDraftSlide) => {
      setSlides((prev) =>
        prev.map((s, idx) => (idx === activeSlideIdx ? updater(s) : s))
      );
    },
    [activeSlideIdx]
  );

  // Redraw canvas whenever active image slide or overlays change
  const redrawCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    const img = baseImageRef.current;
    if (!canvas || !img || !activeSlide || activeSlide.mediaType !== 'image') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // Draw image fitted cleanly inside canvas
    const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);

    // Draw pen strokes
    const strokesToDraw = activeStrokeRef.current
      ? [...activeSlide.strokes, activeStrokeRef.current]
      : activeSlide.strokes;
    for (const stroke of strokesToDraw) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].xRatio * w, stroke.points[0].yRatio * h);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].xRatio * w, stroke.points[i].yRatio * h);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw stickers
    for (const st of activeSlide.stickers) {
      const cached = stickerImgCache.current.get(st.url);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        const size = 96;
        ctx.drawImage(
          cached,
          st.xRatio * w - size / 2,
          st.yRatio * h - size / 2,
          size,
          size
        );
      }
    }

    // Draw text overlays
    for (const txt of activeSlide.texts) {
      ctx.save();
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = txt.color;
      ctx.fillText(txt.text, txt.xRatio * w, txt.yRatio * h);
      ctx.restore();
    }
  }, [activeSlide]);

  React.useEffect(() => {
    if (!activeSlide || activeSlide.mediaType !== 'image') {
      baseImageRef.current = null;
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      baseImageRef.current = img;
      redrawCanvas();
    };
    img.src = activeSlide.previewUrl;
  }, [activeSlide?.id, activeSlide?.previewUrl, activeSlide?.mediaType, redrawCanvas]);

  React.useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  const addSelectedFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setValidationError(null);

    const added: StoryDraftSlide[] = [];
    for (const selected of Array.from(fileList)) {
      const isImage = ACCEPTED_IMAGE_TYPES.includes(selected.type);
      const isVideo =
        ACCEPTED_VIDEO_TYPES.includes(selected.type) || isAcceptedMp4File(selected);

      if (!isImage && !isVideo) {
        const msg = 'Please select JPEG, PNG, WebP images or MP4 videos.';
        setValidationError(msg);
        toast({ variant: 'destructive', title: 'Unsupported file type', description: msg });
        continue;
      }

      if (isImage && selected.size > MAX_IMAGE_BYTES) {
        const msg = 'Story images must be 10MB or smaller.';
        setValidationError(msg);
        toast({ variant: 'destructive', title: 'File too large', description: msg });
        continue;
      }

      if (isVideo && selected.size > MAX_VIDEO_BYTES) {
        const msg = 'Story videos must be 50MB or smaller.';
        setValidationError(msg);
        toast({ variant: 'destructive', title: 'File too large', description: msg });
        continue;
      }

      if (isVideo) {
        const metadata = await readVideoMetadata(selected);
        if (!metadata) {
          toast({ variant: 'destructive', title: 'Invalid video', description: 'Could not read video metadata.' });
          continue;
        }
        const videoDuration = metadata.duration;
        if (Number.isFinite(videoDuration) && videoDuration > MAX_VIDEO_DURATION_SECONDS + 0.5) {
          toast({
            variant: 'destructive',
            title: 'Video too long',
            description: `Videos must be ${MAX_VIDEO_DURATION_SECONDS}s or shorter.`,
          });
          continue;
        }
        const objectUrl = URL.createObjectURL(selected);
        added.push({
          id: `${Date.now()}-${Math.random()}`,
          file: selected,
          mediaType: 'video',
          previewUrl: objectUrl,
          previewPlayable: metadata.playableInBrowser,
          duration: Number.isFinite(videoDuration) ? Math.min(15, Math.max(1, Math.round(videoDuration))) : 15,
          caption: '',
          texts: [],
          stickers: [],
          strokes: [],
        });
      } else {
        const objectUrl = URL.createObjectURL(selected);
        added.push({
          id: `${Date.now()}-${Math.random()}`,
          file: selected,
          mediaType: 'image',
          previewUrl: objectUrl,
          duration: 5,
          caption: '',
          texts: [],
          stickers: [],
          strokes: [],
        });
      }
    }

    if (added.length > 0) {
      setSlides((prev) => {
        const next = [...prev, ...added];
        setActiveSlideIdx(prev.length);
        return next;
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !activeSlide) return;
    const rect = canvas.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (toolMode === 'draw') {
      activeStrokeRef.current = {
        color: activeColor,
        width: brushWidth,
        points: [{ xRatio, yRatio }],
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Check sticker or text hit-test for dragging
    for (let i = activeSlide.texts.length - 1; i >= 0; i--) {
      const t = activeSlide.texts[i];
      if (Math.abs(t.xRatio - xRatio) < 0.2 && Math.abs(t.yRatio - yRatio) < 0.08) {
        dragTargetRef.current = { kind: 'text', id: t.id };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    for (let i = activeSlide.stickers.length - 1; i >= 0; i--) {
      const s = activeSlide.stickers[i];
      if (Math.abs(s.xRatio - xRatio) < 0.14 && Math.abs(s.yRatio - yRatio) < 0.14) {
        dragTargetRef.current = { kind: 'sticker', id: s.id };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !activeSlide) return;
    const rect = canvas.getBoundingClientRect();
    const xRatio = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));

    if (toolMode === 'draw' && activeStrokeRef.current) {
      activeStrokeRef.current.points.push({ xRatio, yRatio });
      redrawCanvas();
      return;
    }

    const drag = dragTargetRef.current;
    if (drag) {
      updateActiveSlide((s) => ({
        ...s,
        texts:
          drag.kind === 'text'
            ? s.texts.map((t) => (t.id === drag.id ? { ...t, xRatio, yRatio } : t))
            : s.texts,
        stickers:
          drag.kind === 'sticker'
            ? s.stickers.map((st) => (st.id === drag.id ? { ...st, xRatio, yRatio } : st))
            : s.stickers,
      }));
    }
  };

  const handleCanvasPointerUp = () => {
    if (toolMode === 'draw' && activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (finished.points.length >= 2) {
        updateActiveSlide((s) => ({ ...s, strokes: [...s.strokes, finished] }));
      }
    }
    dragTargetRef.current = null;
  };

  const handleAddTextOverlay = () => {
    const clean = pendingText.trim();
    if (!clean || !activeSlide || activeSlide.mediaType !== 'image') return;
    updateActiveSlide((s) => ({
      ...s,
      texts: [
        ...s.texts,
        {
          id: `${Date.now()}`,
          text: clean,
          color: activeColor,
          xRatio: 0.5,
          yRatio: 0.5,
        },
      ],
    }));
    setPendingText('');
    setToolMode('move');
  };

  const handleAddSticker = (sticker: StickerItem) => {
    if (!activeSlide || activeSlide.mediaType !== 'image') return;
    const url = normalizeStorageUrl(sticker.fileUrl);
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => redrawCanvas();
    img.src = url;
    stickerImgCache.current.set(url, img);

    updateActiveSlide((s) => ({
      ...s,
      stickers: [
        ...s.stickers,
        {
          id: `${Date.now()}`,
          url,
          name: sticker.name,
          xRatio: 0.5,
          yRatio: 0.45,
        },
      ],
    }));
    setToolMode('move');
  };

  const renderSlideToFile = async (slide: StoryDraftSlide, idx: number): Promise<File> => {
    const hasEdits =
      slide.mediaType === 'image' &&
      (slide.strokes.length > 0 || slide.texts.length > 0 || slide.stickers.length > 0);
    if (!hasEdits) return slide.file;

    // Render slide onto offscreen canvas cleanly if user added overlays on another slide tab too
    const offscreen = document.createElement('canvas');
    offscreen.width = 540;
    offscreen.height = 960;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return slide.file;

    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const i = new window.Image();
      i.onload = () => resolve(i);
      i.onerror = () => resolve(null);
      i.src = slide.previewUrl;
    });
    if (!img) return slide.file;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, offscreen.width, offscreen.height);
    const scale = Math.min(offscreen.width / img.naturalWidth, offscreen.height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (offscreen.width - dw) / 2, (offscreen.height - dh) / 2, dw, dh);

    for (const stroke of slide.strokes) {
      if (stroke.points.length < 2) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width * 1.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].xRatio * offscreen.width, stroke.points[0].yRatio * offscreen.height);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].xRatio * offscreen.width, stroke.points[i].yRatio * offscreen.height);
      }
      ctx.stroke();
    }

    for (const st of slide.stickers) {
      const cached = stickerImgCache.current.get(st.url);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        try {
          ctx.drawImage(
            cached,
            st.xRatio * offscreen.width - 72,
            st.yRatio * offscreen.height - 72,
            144,
            144
          );
        } catch {
          // Skip tainted cross-origin sticker fallback safely
        }
      }
    }

    for (const txt of slide.texts) {
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = txt.color;
      ctx.fillText(txt.text, txt.xRatio * offscreen.width, txt.yRatio * offscreen.height);
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) return slide.file;
    return new File([blob], `story-edited-${idx + 1}.jpg`, { type: 'image/jpeg' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (slides.length === 0 || createStoryMutation.isPending) return;

    setUploadProgress(0);
    try {
      for (let i = 0; i < slides.length; i++) {
        const slide = slides[i];
        const uploadFile = await renderSlideToFile(slide, i);
        await createStoryMutation.mutateAsync({
          file: uploadFile,
          mediaType: slide.mediaType,
          duration: slide.duration,
          caption: slide.caption.trim() || undefined,
          onProgress: (p) => {
            const overall = Math.round(((i + p / 100) / slides.length) * 100);
            setUploadProgress(overall);
          },
        });
      }
      onOpenChange(false);
      onSuccess?.();
    } finally {
      setUploadProgress(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Story</DialogTitle>
          <DialogDescription>
            Pick one or multiple photos/videos (up to 15s). Visible to followers for 24h.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {slides.length === 0 ? (
            <div className="border-2 border-dashed border-muted-foreground/30 rounded-xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Choose photos, videos, or use camera</p>
                <p className="text-xs text-muted-foreground">
                  JPEG, PNG, WebP up to 10MB (multi-select) · MP4 up to 50MB (max 15s)
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-1.5 text-xs"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Gallery
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => cameraInputRef.current?.click()}
                  className="gap-1.5 text-xs"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Camera
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Slide switcher thumbnails if multi-select */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    className={cn(
                      'relative w-12 h-14 rounded-lg overflow-hidden border-2 shrink-0 bg-black',
                      idx === activeSlideIdx ? 'border-primary' : 'border-transparent opacity-70'
                    )}
                  >
                    {s.mediaType === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.previewUrl} alt={`Slide ${idx + 1}`} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white">
                        <Video className="w-4 h-4" />
                      </div>
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Add more slides"
                  className="w-12 h-14 rounded-lg border border-dashed border-border flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Active Stage */}
              {activeSlide && (
                <div className="relative rounded-xl overflow-hidden bg-black flex items-center justify-center">
                  {activeSlide.mediaType === 'image' ? (
                    <canvas
                      ref={canvasRef}
                      width={360}
                      height={540}
                      onPointerDown={handleCanvasPointerDown}
                      onPointerMove={handleCanvasPointerMove}
                      onPointerUp={handleCanvasPointerUp}
                      className={cn(
                        'max-h-72 w-auto touch-none rounded-lg',
                        toolMode === 'draw' ? 'cursor-crosshair' : 'cursor-grab'
                      )}
                    />
                  ) : activeSlide.previewPlayable === false ? (
                    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center text-white/85">
                      <Video className="w-8 h-8 text-primary" />
                      <p className="text-xs font-medium line-clamp-2 break-all">
                        {activeSlide.file.name}
                      </p>
                      <p className="text-[11px] text-white/60">
                        Preview unavailable in this browser ({activeSlide.duration}s); ready to upload
                      </p>
                    </div>
                  ) : (
                    <video
                      src={activeSlide.previewUrl}
                      controls
                      autoPlay
                      loop
                      muted
                      playsInline
                      onError={() =>
                        updateActiveSlide((s) => ({ ...s, previewPlayable: false }))
                      }
                      className="max-h-72 w-auto"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const removed = slides[activeSlideIdx];
                      if (removed) URL.revokeObjectURL(removed.previewUrl);
                      const next = slides.filter((_, idx) => idx !== activeSlideIdx);
                      setSlides(next);
                      setActiveSlideIdx(Math.max(0, Math.min(activeSlideIdx, next.length - 1)));
                    }}
                    disabled={createStoryMutation.isPending}
                    aria-label="Remove slide"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-black/90 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Image Editor Tools (Move / Draw / Text / Sticker) */}
              {activeSlide?.mediaType === 'image' && (
                <div className="p-2.5 rounded-xl border bg-muted/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={toolMode === 'move' ? 'default' : 'ghost'}
                        onClick={() => setToolMode('move')}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        <Move className="w-3.5 h-3.5" />
                        Move
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={toolMode === 'draw' ? 'default' : 'ghost'}
                        onClick={() => setToolMode('draw')}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        Draw
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={toolMode === 'text' ? 'default' : 'ghost'}
                        onClick={() => setToolMode('text')}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        <Type className="w-3.5 h-3.5" />
                        Text
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setStickerPickerOpen(true)}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        <Sticker className="w-3.5 h-3.5" />
                        Sticker
                      </Button>
                    </div>

                    {activeSlide.strokes.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => updateActiveSlide((s) => ({ ...s, strokes: [] }))}
                        className="h-7 px-2 text-xs text-muted-foreground gap-1"
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        Clear ink
                      </Button>
                    )}
                  </div>

                  {/* Color Swatches + Thickness / Text Input */}
                  {(toolMode === 'draw' || toolMode === 'text') && (
                    <div className="space-y-2 pt-1 border-t border-border/60">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {COLOR_OPTIONS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              aria-label={`Color ${c.label}`}
                              onClick={() => setActiveColor(c.hex)}
                              className={cn(
                                'w-5 h-5 rounded-full border-2 transition-transform',
                                c.swatchClass,
                                activeColor === c.hex && 'ring-2 ring-primary ring-offset-1 scale-110'
                              )}
                            />
                          ))}
                        </div>

                        {toolMode === 'draw' && (
                          <div className="flex items-center gap-1">
                            {[3, 6, 12].map((w) => (
                              <Button
                                key={w}
                                type="button"
                                size="sm"
                                variant={brushWidth === w ? 'secondary' : 'ghost'}
                                onClick={() => setBrushWidth(w)}
                                className="h-6 px-2 text-[11px]"
                              >
                                {w}px
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>

                      {toolMode === 'text' && (
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={pendingText}
                            onChange={(e) => setPendingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTextOverlay();
                              }
                            }}
                            placeholder="Type overlay text..."
                            maxLength={60}
                            className="h-8 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={handleAddTextOverlay}
                            disabled={!pendingText.trim()}
                            className="h-8 text-xs shrink-0"
                          >
                            Add
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <StickerPicker
                open={stickerPickerOpen}
                onOpenChange={setStickerPickerOpen}
                onSelectSticker={handleAddSticker}
                title="Add Story Sticker"
              />
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,.mp4"
            onChange={(e) => void addSelectedFiles(e.target.files)}
            className="hidden"
            data-testid="story-file-input"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,.mp4"
            capture="environment"
            onChange={(e) => void addSelectedFiles(e.target.files)}
            className="hidden"
            data-testid="story-camera-input"
          />

          {validationError && (
            <p className="text-xs text-destructive font-medium">{validationError}</p>
          )}

          {activeSlide && activeSlide.mediaType === 'image' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <Label htmlFor="story-duration" className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  Display duration
                </Label>
                <span className="font-medium text-foreground">{activeSlide.duration}s</span>
              </div>
              <input
                id="story-duration"
                type="range"
                min={3}
                max={15}
                value={activeSlide.duration}
                onChange={(e) =>
                  updateActiveSlide((s) => ({ ...s, duration: Number(e.target.value) }))
                }
                disabled={createStoryMutation.isPending}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          )}

          {activeSlide && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <Label htmlFor="story-caption">Caption (optional)</Label>
                <span className="text-muted-foreground">{activeSlide.caption.length} / 200</span>
              </div>
              <Input
                id="story-caption"
                placeholder="Add a caption..."
                value={activeSlide.caption}
                maxLength={200}
                onChange={(e) =>
                  updateActiveSlide((s) => ({ ...s, caption: e.target.value }))
                }
                disabled={createStoryMutation.isPending}
              />
            </div>
          )}

          {uploadProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Uploading story...</span>
                <span>{uploadProgress}%</span>
              </div>
              <progress
                value={uploadProgress}
                max={100}
                className="block w-full h-1.5 appearance-none overflow-hidden bg-muted rounded-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-webkit-progress-value]:transition-all [&::-moz-progress-bar]:bg-primary"
              />
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createStoryMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={slides.length === 0 || createStoryMutation.isPending}
              className="gap-1.5"
            >
              {createStoryMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {slides.length > 1 ? `Share ${slides.length} Stories` : 'Share to Story'}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

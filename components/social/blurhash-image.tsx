'use client';

import * as React from 'react';
import { decode } from 'blurhash';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { cn } from '@/lib/utils';

interface BlurhashImageProps extends React.HTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  blurhash?: string | null;
  containerClassName?: string;
  sizes?: string;
  loading?: 'lazy' | 'eager';
}

const CANVAS_W = 32;
const CANVAS_H = 24;

export function BlurhashCanvas({
  hash,
  className,
}: {
  hash: string;
  className?: string;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hash) return;
    try {
      const pixels = decode(hash, CANVAS_W, CANVAS_H);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imageData = ctx.createImageData(CANVAS_W, CANVAS_H);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
    } catch {
      // Ignore invalid blurhash strings and leave fallback background
    }
  }, [hash]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      aria-hidden="true"
      className={cn('w-full h-full object-cover', className)}
    />
  );
}

/**
 * Image wrapper displaying decoded blurhash placeholder (or muted shimmer)
 * while loading, then fading the loaded image in smoothly.
 */
export function BlurhashImage({
  src,
  alt,
  blurhash,
  className,
  containerClassName,
  sizes = '(max-width: 768px) 100vw, 600px',
  onLoad,
  onError,
  ...rest
}: BlurhashImageProps) {
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    setLoaded(false);
  }, [src]);

  return (
    <div className={cn('relative overflow-hidden bg-muted/40', containerClassName)}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        >
          {blurhash ? (
            <BlurhashCanvas hash={blurhash} className="scale-110 blur-sm" />
          ) : (
            <div className="w-full h-full animate-pulse bg-muted" />
          )}
        </div>
      )}
      <OptimizedImage
        src={src}
        alt={alt}
        width={800}
        height={600}
        sizes={sizes}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        onError={(e) => {
          setLoaded(true);
          onError?.(e);
        }}
        className={cn(
          'transition-opacity duration-300',
          loaded ? 'opacity-100' : 'opacity-0',
          className
        )}
        {...rest}
      />
    </div>
  );
}

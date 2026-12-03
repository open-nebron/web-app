'use client';

import * as React from 'react';
import Image, { type ImageProps } from 'next/image';
import { canOptimizeImageSrc } from '@/lib/performance';

export interface OptimizedImageProps
  extends Omit<ImageProps, 'src' | 'alt' | 'width' | 'height' | 'fill'> {
  src: string;
  alt: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
}

/**
 * Wrapper around next/image with responsive `sizes` and automatic `unoptimized`
 * fallback for local blob/data URLs or third-party hosts not listed in next.config.
 */
export function OptimizedImage({
  src,
  alt,
  fill,
  width,
  height,
  sizes = '(max-width: 768px) 100vw, 600px',
  unoptimized,
  ...rest
}: OptimizedImageProps) {
  const shouldUnoptimize = unoptimized ?? !canOptimizeImageSrc(src);

  if (fill || (!width && !height)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        unoptimized={shouldUnoptimize}
        {...rest}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width ?? 800}
      height={height ?? 600}
      sizes={sizes}
      unoptimized={shouldUnoptimize}
      {...rest}
    />
  );
}

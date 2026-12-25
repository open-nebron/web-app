import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.nebron.live';

export function getApiBaseForSeo(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || 'https://app.nebron.live';
}

export function buildOgMetadata(opts: {
  title: string;
  description: string;
  image?: string | null;
  urlPath: string;
  largeImage?: boolean;
}): Metadata {
  const imageUrl =
    opts.image && (opts.image.startsWith('http://') || opts.image.startsWith('https://'))
      ? opts.image
      : `${SITE_URL}/logo-icon.jpg`;

  return {
    title: opts.title,
    description: opts.description,
    openGraph: {
      type: 'website',
      siteName: 'Nebron',
      url: `${SITE_URL}${opts.urlPath}`,
      title: opts.title,
      description: opts.description,
      images: [{ url: imageUrl, alt: opts.title }],
    },
    twitter: {
      card: opts.largeImage ? 'summary_large_image' : 'summary',
      title: opts.title,
      description: opts.description,
      images: [imageUrl],
    },
  };
}

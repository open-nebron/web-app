import type { Metadata } from 'next';
import { buildOgMetadata, getApiBaseForSeo } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await fetch(
      `${getApiBaseForSeo()}/api/core/reels/${encodeURIComponent(id)}/preview`,
      { next: { revalidate: 120 }, signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      const authorName = data.author?.name || data.author?.username || 'Nebron Creator';
      const caption = data.caption?.trim() || `Watch this reel by @${data.author?.username || 'creator'} on Nebron.`;
      return buildOgMetadata({
        title: `${authorName} on Nebron Reels`,
        description: caption,
        image: data.thumbnailUrl || data.author?.avatarUrl,
        urlPath: `/reels/${id}`,
        largeImage: Boolean(data.thumbnailUrl),
      });
    }
  } catch {
    // Fallback below
  }
  return buildOgMetadata({
    title: 'Watch Reel on Nebron',
    description: 'Discover short videos and creators on Nebron.',
    urlPath: `/reels/${id}`,
  });
}

export default function ReelDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}

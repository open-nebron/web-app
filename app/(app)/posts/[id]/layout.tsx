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
      `${getApiBaseForSeo()}/api/core/posts/${encodeURIComponent(id)}/public`,
      { next: { revalidate: 120 }, signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      const authorName = data.author?.name || data.author?.username || 'Nebron User';
      const body = data.body?.trim() || `View this post by @${data.author?.username || 'user'} on Nebron.`;
      return buildOgMetadata({
        title: `${authorName} on Nebron`,
        description: body.slice(0, 180),
        image: data.imageUrl || data.author?.avatarUrl,
        urlPath: `/posts/${id}`,
        largeImage: Boolean(data.imageUrl),
      });
    }
  } catch {
    // Fallback below
  }
  return buildOgMetadata({
    title: 'Post on Nebron',
    description: 'View posts and conversations on Nebron.',
    urlPath: `/posts/${id}`,
  });
}

export default function PostDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}

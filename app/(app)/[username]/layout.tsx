import type { Metadata } from 'next';
import { buildOgMetadata, getApiBaseForSeo } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  try {
    const res = await fetch(
      `${getApiBaseForSeo()}/api/core/profiles/${encodeURIComponent(username)}/public`,
      { next: { revalidate: 120 }, signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      const p = data.profile;
      if (p?.username) {
        const displayName = p.name || p.username;
        const desc =
          p.bio?.trim() ||
          `@${p.username} on Nebron · ${p.followerCount ?? 0} followers`;
        return buildOgMetadata({
          title: `${displayName} (@${p.username})`,
          description: desc.slice(0, 180),
          image: p.avatarUrl,
          urlPath: `/${p.username}`,
        });
      }
    }
  } catch {
    // Fallback below
  }
  return buildOgMetadata({
    title: `@${username}`,
    description: 'View this profile on Nebron.',
    urlPath: `/${username}`,
  });
}

export default function ProfileUsernameLayout({ children }: { children: React.ReactNode }) {
  return children;
}

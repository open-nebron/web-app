import type { Metadata } from 'next';
import { buildOgMetadata, getApiBaseForSeo } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  try {
    const res = await fetch(
      `${getApiBaseForSeo()}/api/spaces/spaces/invites/${encodeURIComponent(code)}/preview`,
      { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      const s = data.space;
      if (s?.name) {
        const desc =
          s.description?.trim() ||
          `You're invited to join ${s.name} on Nebron (${s.memberCount ?? 1} members, ${s.onlineCount ?? 0} online).`;
        return buildOgMetadata({
          title: `Join ${s.name} on Nebron`,
          description: desc,
          image: s.bannerUrl || s.iconUrl,
          urlPath: `/join/${code}`,
          largeImage: Boolean(s.bannerUrl),
        });
      }
    }
  } catch {
    // Fallback below
  }
  return buildOgMetadata({
    title: 'Invite on Nebron',
    description: 'Accept this invite to join on Nebron.',
    urlPath: `/join/${code}`,
  });
}

export default function JoinInviteLayout({ children }: { children: React.ReactNode }) {
  return children;
}

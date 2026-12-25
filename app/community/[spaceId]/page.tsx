import type { Metadata } from 'next';
import { OpenCommunityViewer } from '@/components/spaces/open-community-viewer';
import { buildOgMetadata, getApiBaseForSeo } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ spaceId: string }>;
}): Promise<Metadata> {
  const { spaceId } = await params;
  try {
    const res = await fetch(
      `${getApiBaseForSeo()}/api/spaces/spaces/${encodeURIComponent(spaceId)}/open`,
      { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      const s = data.space;
      if (s?.name) {
        const desc =
          s.description?.trim() ||
          `Browse ${s.name} on Nebron — ${s.memberCount ?? 1} members, ${s.onlineCount ?? 0} online. No login required to read channels.`;
        return buildOgMetadata({
          title: `${s.name} — Open Community`,
          description: desc,
          image: s.bannerUrl || s.iconUrl,
          urlPath: `/community/${spaceId}`,
          largeImage: Boolean(s.bannerUrl),
        });
      }
    }
  } catch {
    // Fallback below
  }
  return buildOgMetadata({
    title: 'Open Community',
    description: 'Browse public channels and discussions on Nebron without logging in.',
    urlPath: `/community/${spaceId}`,
  });
}

export default async function OpenCommunityPage({
  params,
}: {
  params: Promise<{ spaceId: string }>;
}) {
  const { spaceId } = await params;
  return <OpenCommunityViewer spaceId={spaceId} />;
}

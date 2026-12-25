import type { Metadata } from 'next';
import { OpenCommunityViewer } from '@/components/spaces/open-community-viewer';
import { buildOgMetadata, getApiBaseForSeo } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ spaceId: string; channelId: string }>;
}): Promise<Metadata> {
  const { spaceId, channelId } = await params;
  try {
    const res = await fetch(
      `${getApiBaseForSeo()}/api/spaces/spaces/${encodeURIComponent(spaceId)}/open`,
      { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      const s = data.space;
      const ch = (data.channels || []).find((c: { id: string; name?: string; topic?: string }) => c.id === channelId);
      if (s?.name) {
        const title = ch?.name ? `#${ch.name} · ${s.name}` : `${s.name} — Open Community`;
        const desc =
          ch?.topic?.trim() ||
          s.description?.trim() ||
          `Browse ${s.name} on Nebron — ${s.memberCount ?? 1} members, ${s.onlineCount ?? 0} online.`;
        return buildOgMetadata({
          title,
          description: desc,
          image: s.bannerUrl || s.iconUrl,
          urlPath: `/community/${spaceId}/channels/${channelId}`,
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
    urlPath: `/community/${spaceId}/channels/${channelId}`,
  });
}

export default async function OpenCommunityChannelPage({
  params,
}: {
  params: Promise<{ spaceId: string; channelId: string }>;
}) {
  const { spaceId, channelId } = await params;
  return <OpenCommunityViewer spaceId={spaceId} initialChannelId={channelId} />;
}

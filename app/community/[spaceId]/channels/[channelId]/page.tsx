import { OpenCommunityViewer } from '@/components/spaces/open-community-viewer';

export default async function OpenCommunityChannelPage({
  params,
}: {
  params: Promise<{ spaceId: string; channelId: string }>;
}) {
  const { spaceId, channelId } = await params;
  return <OpenCommunityViewer spaceId={spaceId} initialChannelId={channelId} />;
}

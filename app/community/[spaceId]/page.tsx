import { OpenCommunityViewer } from '@/components/spaces/open-community-viewer';

export default async function OpenCommunityPage({
  params,
}: {
  params: Promise<{ spaceId: string }>;
}) {
  const { spaceId } = await params;
  return <OpenCommunityViewer spaceId={spaceId} />;
}

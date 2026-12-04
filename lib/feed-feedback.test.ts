import { describe, it, expect, vi, beforeEach } from 'vitest';
import { socialApi } from './social-api';
import { undoFeedFeedback } from './feed-feedback';
import { mapRecommendationItemToPost } from '@/hooks/use-recommendations';

describe('Feed Negative Feedback & Reason Mapping (REC2-2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('maps reasonLabel and scoreBreakdown onto mapped Post items', () => {
    const mapped = mapRecommendationItemToPost({
      contentType: 'post',
      score: 0.72,
      reason: 'similar_interest',
      reasonLabel: 'Because you liked similar content',
      scoreBreakdown: {
        velocity: 0.4,
        quality: 1.0,
        affinity: 0.6,
        recency: 0.8,
        exploration: 0,
      },
      content: {
        id: 'p1',
        body: 'Test body',
        likeCount: 5,
        commentCount: 1,
        likedByViewer: false,
        createdAt: new Date().toISOString(),
        author: {
          userId: 'a1',
          username: 'alice',
          name: 'Alice',
          avatarUrl: null,
          verified: false,
        },
      },
    });

    expect(mapped.reasonLabel).toBe('Because you liked similar content');
    expect(mapped.scoreBreakdown?.quality).toBe(1.0);
  });

  it('undoFeedFeedback calls DELETE feedback API and invokes onUndoSuccess', async () => {
    const deleteSpy = vi.spyOn(socialApi, 'deleteFeedFeedback').mockResolvedValueOnce(undefined);
    const onUndoSuccess = vi.fn();

    const restored = await undoFeedFeedback({
      targetType: 'content',
      targetId: 'post_123',
      onUndoSuccess,
    });

    expect(restored).toBe(true);
    expect(deleteSpy).toHaveBeenCalledWith('content', 'post_123');
    expect(onUndoSuccess).toHaveBeenCalledTimes(1);
  });
});

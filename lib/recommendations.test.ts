import { describe, expect, it } from 'vitest';
import { mapRecommendationItemToPost } from '@/hooks/use-recommendations';
import type { RecommendationFeedItem } from './types';

describe('mapRecommendationItemToPost', () => {
  it('preserves reel metadata, thumbnail, videoUrl, duration, and likedByMe fallback', () => {
    const item: RecommendationFeedItem = {
      contentType: 'reel',
      score: 0.92,
      reason: 'trending',
      content: {
        id: '6b0fc1719625f69dc827079b',
        body: undefined as unknown as string,
        caption: 'Amazing vertical video',
        thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
        videoUrl: 'https://cdn.example.com/video.mp4',
        duration: 42,
        likeCount: 15,
        commentCount: 3,
        saveCount: 2,
        shareCount: 1,
        likedByViewer: undefined as unknown as boolean,
        likedByMe: true,
        savedByViewer: true,
        createdAt: '2026-12-02T07:00:00.000Z',
        author: {
          userId: 'u1',
          username: 'creator',
          name: 'Creator',
          avatarUrl: null,
        },
      },
    };

    const mapped = mapRecommendationItemToPost(item);
    expect(mapped.contentType).toBe('reel');
    expect(mapped.id).toBe('6b0fc1719625f69dc827079b');
    expect(mapped.body).toBe('Amazing vertical video');
    expect(mapped.imageUrl).toBe('https://cdn.example.com/thumb.jpg');
    expect(mapped.videoUrl).toBe('https://cdn.example.com/video.mp4');
    expect(mapped.duration).toBe(42);
    expect(mapped.likedByViewer).toBe(true);
    expect(mapped.savedByViewer).toBe(true);
    expect(mapped.recommendationReason).toBe('trending');
  });

  it('preserves post contentType and body cleanly', () => {
    const item: RecommendationFeedItem = {
      contentType: 'post',
      score: 0.85,
      reason: 'following',
      content: {
        id: 'p123',
        body: 'Hello post',
        imageUrl: 'https://cdn.example.com/img.png',
        likeCount: 4,
        commentCount: 1,
        likedByViewer: false,
        createdAt: '2026-12-02T07:00:00.000Z',
        author: {
          userId: 'u2',
          username: 'writer',
          name: 'Writer',
          avatarUrl: null,
        },
      },
    };

    const mapped = mapRecommendationItemToPost(item);
    expect(mapped.contentType).toBe('post');
    expect(mapped.body).toBe('Hello post');
    expect(mapped.imageUrl).toBe('https://cdn.example.com/img.png');
    expect(mapped.videoUrl).toBeNull();
    expect(mapped.likedByViewer).toBe(false);
  });
});
